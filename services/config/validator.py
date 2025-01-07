import itertools
import json
import logging
import os
from pathlib import Path
import shutil
from typing import Any, Final, Literal, ReadOnly, TypedDict, cast
import zoneinfo

import boto3
import jsonschema
import jsonschema.exceptions
from mypy_boto3_codepipeline import CodePipelineClient
from mypy_boto3_s3 import S3Client

from config.schema import CONFIGURATION_SCHEMA
from shared.config import (
    AppConfig,
    MarketingConfig,
    PriceLookupKeys,
    PricingCategories,
    PricingCategory,
    PricingConfig,
    Sale,
)
from shared.date import convert_simple_date_to_datetime
from shared.dynamo import DynamoAdapter
from shared.environment import get_effective_application_stage_name, require
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.metrics import use_metrics
from shared.secret import get_typed_secret

_EFFECTIVE_STAGE: Final = get_effective_application_stage_name()
_LEMONSQUEEZY_SECRET_NAME: Final = require("LEMONSQUEEZY_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")

_lemonsqueezy_secret: Final = get_typed_secret(
    _LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys
)
_lemonsqueezy_adapter: Final = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
        metrics_generator=use_metrics,
    ),
    DynamoAdapter(_SUBSCRIPTION_TABLE_NAME),
)


logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class _CodePipelineJobAttributesDataActionConfigurationAttributes(TypedDict):
    FunctionName: ReadOnly[str]


class _CodePipelineJobAttributesDataActionConfiguration(TypedDict):
    configuration: ReadOnly[_CodePipelineJobAttributesDataActionConfigurationAttributes]


class _CodePipelineJobAttributesDataArtifactCredentials(TypedDict):
    accessKeyId: ReadOnly[str]
    secretAccessKey: ReadOnly[str]
    sessionToken: ReadOnly[str]
    expirationTime: ReadOnly[int]


class _CodePipelineJobAttributesDataArtifactS3Location(TypedDict):
    bucketName: ReadOnly[str]
    objectKey: ReadOnly[str]


class _CodePipelineJobAttributesDataArtifactS3(TypedDict):
    type: ReadOnly[Literal["S3"]]
    s3Location: ReadOnly[_CodePipelineJobAttributesDataArtifactS3Location]


class _CodePipelineJobAttributesDataArtifact(TypedDict):
    name: ReadOnly[str]
    revision: ReadOnly[str | None]
    location: ReadOnly[_CodePipelineJobAttributesDataArtifactS3]


class _CodePipelineJobAttributesData(TypedDict):
    actionConfiguration: ReadOnly[_CodePipelineJobAttributesDataActionConfiguration]
    inputArtifacts: ReadOnly[list[_CodePipelineJobAttributesDataArtifact]]
    outputArtifacts: ReadOnly[list[_CodePipelineJobAttributesDataArtifact]]
    artifactCredentials: ReadOnly[_CodePipelineJobAttributesDataArtifactCredentials]


class _CodePipelineJobAttributes(TypedDict):
    id: ReadOnly[str]
    accountId: ReadOnly[str]
    data: ReadOnly[_CodePipelineJobAttributesData]


class CodePipelineEvent(
    TypedDict(
        "_CodePipelineEvent",
        {"CodePipeline.job": ReadOnly[_CodePipelineJobAttributes]},
    )
):
    pass


def handler(event: CodePipelineEvent, _context: Any):
    logger.error(event)

    code_pipeline: CodePipelineClient = boto3.client("codepipeline")

    try:
        built_artifact = event["CodePipeline.job"]["data"]["inputArtifacts"][0]
    except (KeyError, IndexError, AttributeError):
        code_pipeline.put_job_failure_result(
            jobId=event["CodePipeline.job"]["id"],
            failureDetails={
                "message": "Failed to find the artifact",
                "type": "JobFailed",
            },
        )
        return

    s3_location = built_artifact["location"]["s3Location"]

    os.chdir("/tmp")  # noqa: S108

    s3: S3Client = boto3.client("s3")
    try:
        s3.download_file(
            Bucket=s3_location["bucketName"],
            Key=s3_location["objectKey"],
            Filename="artifact.zip",
        )
    except Exception:
        logger.exception("Failed to load artifact from S3")
        code_pipeline.put_job_failure_result(
            jobId=event["CodePipeline.job"]["id"],
            failureDetails={
                "message": "Failed to load artifact from S3",
                "type": "JobFailed",
            },
        )
        return

    shutil.unpack_archive("artifact.zip", format="zip")

    logger.error(os.listdir())

    try:
        with Path("/tmp/full-config.json").open() as config_file:  # noqa: S108
            config = json.load(config_file)
    except Exception:
        logger.exception("Failed to load the config file")
        code_pipeline.put_job_failure_result(
            jobId=event["CodePipeline.job"]["id"],
            failureDetails={
                "message": "Failed to load the config file",
                "type": "JobFailed",
            },
        )
        return

    try:
        _validate_config(config)
    except Exception:
        logger.exception("Failed to validate config")
        code_pipeline.put_job_failure_result(
            jobId=event["CodePipeline.job"]["id"],
            failureDetails={
                "message": "Failed to validate the config",
                "type": "JobFailed",
            },
        )
    else:
        code_pipeline.put_job_success_result(jobId=event["CodePipeline.job"]["id"])


def _validate_config(raw_data: dict[str, Any]):
    try:
        jsonschema.validate(raw_data, CONFIGURATION_SCHEMA)
    except jsonschema.exceptions.ValidationError:
        error_message = "Config doesn't match the schema"
        raise RuntimeError(error_message)
    instance = cast(AppConfig, raw_data)
    _validate_pricing_config(instance["pricing"])
    _validate_marketing_config(instance["marketing"])


def _validate_pricing_config(pricing_config: PricingConfig):
    _validate_timezone(pricing_config["sale_timezone"])
    _validate_price_ids_in_processor(pricing_config)

    # _validate_date_ranges(pricing_config["business"]["sales"])
    _validate_date_ranges(pricing_config["personal"]["sales"])

    _validate_plan_names_match_pricing_keys(pricing_config)
    _validate_sale_tier_prices_exist(pricing_config)


def _validate_timezone(timezone: str):
    if timezone not in zoneinfo.available_timezones():
        error_message = f'Invalid timezone: "{timezone}"'
        raise RuntimeError(error_message)


def _validate_price_ids_in_processor(pricing_config: PricingConfig):
    price_ids = list(_collect_all_price_ids(pricing_config))

    prices = _lemonsqueezy_adapter.get_prices_by_variant_ids(price_ids)

    if len(prices) != len(price_ids):
        error_message = (
            "One or more price IDs listed in config don't exist in Lemon Squeezy"
        )
        raise RuntimeError(error_message)


def _collect_all_price_ids(pricing_config: PricingConfig):
    price_set: set[str] = set()
    # _append_prices(price_set, pricing_config["business"]["prices"]["default"])
    _append_prices(price_set, pricing_config["personal"]["prices"]["default"])
    # _append_prices(price_set, pricing_config["business"]["prices"]["complimentary"])
    _append_prices(price_set, pricing_config["personal"]["prices"]["complimentary"])
    # for sale in pricing_config["business"]["prices"]["tiers"]:
    #     _append_prices(price_set, sale["prices"])
    for sale in pricing_config["personal"]["prices"]["tiers"]:
        _append_prices(price_set, sale["prices"])
    return price_set


def _append_prices(price_set: set[str], prices: PriceLookupKeys):
    for price in itertools.chain(prices["annual"].values(), prices["monthly"].values()):
        price_set.add(price[_EFFECTIVE_STAGE])


def _validate_date_ranges(sales: list[Sale]):
    for sale in sales:
        _validate_date_range(sale["start_date"], sale["end_date"])


def _validate_date_range(start_date_str: str, end_date_str: str):
    try:
        start_date = convert_simple_date_to_datetime(start_date_str)
    except Exception as e:
        error_message = f"Invalid start date string [{start_date_str}] found: {e}"
        raise RuntimeError(error_message)

    try:
        end_date = convert_simple_date_to_datetime(end_date_str)
    except Exception as e:
        error_message = f"Invalid end date string [{end_date_str}] found: {e}"
        raise RuntimeError(error_message)

    if start_date > end_date:
        error_message = (
            f"Start date [{start_date_str}] is greater than end date [{end_date_str}]"
        )
        raise RuntimeError(error_message)


def _validate_plan_names_match_pricing_keys(pricing_config: PricingConfig):
    # _validate_subcategory_plan_names_match_pricing_keys(pricing_config, "business")
    _validate_subcategory_plan_names_match_pricing_keys(pricing_config, "personal")


def _validate_subcategory_plan_names_match_pricing_keys(
    pricing_config: PricingConfig, category: PricingCategories
):
    if category == "business":
        raise NotImplementedError
    known_plan_names = {plan["name"] for plan in pricing_config[category]["plans"]}
    _validate_keys(known_plan_names, pricing_config[category]["prices"]["default"])
    _validate_keys(
        known_plan_names, pricing_config[category]["prices"]["complimentary"]
    )
    for sale in pricing_config[category]["prices"]["tiers"]:
        _validate_keys(known_plan_names, sale["prices"])


def _validate_keys(known_keys: set[str], prices: PriceLookupKeys):
    if set(prices["annual"].keys()) != known_keys:
        error_message = "Annual pricing plans don't match known plans"
        raise RuntimeError(error_message)
    if set(prices["monthly"].keys()) != known_keys:
        error_message = "Monthly pricing plans don't match known plans"
        raise RuntimeError(error_message)


def _validate_sale_tier_prices_exist(pricing_config: PricingConfig):
    # _validate_sale_tier_prices_exist_for_category(pricing_config["business"])
    _validate_sale_tier_prices_exist_for_category(pricing_config["personal"])


def _validate_sale_tier_prices_exist_for_category(pricing_category: PricingCategory):
    tier_names = {sale["name"] for sale in pricing_category["prices"]["tiers"]}
    for sale in pricing_category["sales"]:
        if sale["tier"] not in tier_names:
            error_message = f"Sale tier {sale['tier']} doesn't exist"
            raise RuntimeError(error_message)


def _validate_marketing_config(marketing_config: MarketingConfig):
    product_updates_id = marketing_config["lists"]["product_updates_id"]
    leads_id = marketing_config["lists"]["leads_id"]
    personal_customers_id = marketing_config["lists"]["personal_customers_id"]
    enterprise_customers_id = marketing_config["lists"]["enterprise_customers_id"]
    service_terms_updates_id = marketing_config["lists"]["service_terms_updates_id"]
    retargeting_id = marketing_config["lists"]["retargeting_id"]
    product_feedback_id = marketing_config["lists"]["product_feedback_id"]

    if (
        len(
            {
                product_updates_id,
                leads_id,
                personal_customers_id,
                enterprise_customers_id,
                service_terms_updates_id,
                retargeting_id,
                product_feedback_id,
            }
        )
        != 7
    ):
        error_message = "Marketing list IDs must be unique"
        raise RuntimeError(error_message)
