from collections.abc import Callable, Mapping
from datetime import timedelta
import json
import logging
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from cachetools import TTLCache, cached
from cachetools.keys import hashkey

from post_submitter.config import RedditPostSubmissionServiceConfig
from shared.date import convert_friendly_interval_to_hours
from shared.reddit import ContentPeriod
from shared.s3 import S3Adapter

logger: Final = logging.getLogger(__name__)


PricingCategories = Literal["business", "personal"]
PaymentPeriod = Literal["monthly", "annual"]
SubscriptionTypeLiteral = str


class LookupKeyPerStage(TypedDict):
    dev: ReadOnly[str]
    beta: ReadOnly[str]
    prod: ReadOnly[str]


class PriceLookupKeys(TypedDict):
    monthly: ReadOnly[dict[SubscriptionTypeLiteral, LookupKeyPerStage]]
    annual: ReadOnly[dict[SubscriptionTypeLiteral, LookupKeyPerStage]]


class Sale(TypedDict):
    title: ReadOnly[str]
    description: ReadOnly[str]
    start_date: ReadOnly[str]
    end_date: ReadOnly[str]
    tier: ReadOnly[str]


class PricingTier(TypedDict):
    name: ReadOnly[str]
    recurring: ReadOnly[bool]
    prices: ReadOnly[PriceLookupKeys]


class PricesField(TypedDict):
    default: ReadOnly[PriceLookupKeys]
    complimentary: ReadOnly[PriceLookupKeys]
    tiers: ReadOnly[list[PricingTier]]


class _PlanAttributes(TypedDict):
    name: ReadOnly[str]
    buyable: ReadOnly[bool]


class PricingCategory(TypedDict):
    plans: ReadOnly[list[_PlanAttributes]]
    prices: ReadOnly[PricesField]
    sales: ReadOnly[list[Sale]]


class PricingConfig(TypedDict):
    # business: ReadOnly[PricingCategory]
    personal: ReadOnly[PricingCategory]
    sale_timezone: ReadOnly[str]


class StageList(TypedDict):
    dev: ReadOnly[list[str] | None]
    beta: ReadOnly[list[str] | None]
    prod: ReadOnly[list[str] | None]


class AccessConfig(TypedDict):
    whitelist: ReadOnly[StageList]
    blacklist: ReadOnly[StageList]
    reddit_blacklist: ReadOnly[list[str]]


class PersonalLimits(TypedDict):
    monthly_posts: ReadOnly[int | None]
    reddit_accounts: ReadOnly[int | None]
    storage_bytes: ReadOnly[int | None]
    support: ReadOnly[Literal["none", "basic", "premium"]]


class BusinessLimits(PersonalLimits):
    team_members: ReadOnly[int]


class LimitsConfig(TypedDict):
    business: ReadOnly[Mapping[SubscriptionTypeLiteral, BusinessLimits]]
    personal: ReadOnly[
        Mapping[
            SubscriptionTypeLiteral,
            PersonalLimits,
        ]
    ]


class _PostIndexingConfig(TypedDict):
    all_time: ReadOnly[str]
    year: ReadOnly[str]
    month: ReadOnly[str]


class _SubredditIndexingConfig(TypedDict):
    autocomplete: ReadOnly[str]
    metadata: ReadOnly[str]
    posts: ReadOnly[_PostIndexingConfig]


class IndexingConfig(TypedDict):
    subreddit: ReadOnly[_SubredditIndexingConfig]


class _MarketingListConfig(TypedDict):
    product_updates_id: ReadOnly[int]
    leads_id: ReadOnly[int]
    personal_customers_id: ReadOnly[int]
    enterprise_customers_id: ReadOnly[int]
    service_terms_updates_id: ReadOnly[int]
    retargeting_id: ReadOnly[int]
    product_feedback_id: ReadOnly[int]


class _MarketingFieldsConfig(TypedDict):
    user_id: ReadOnly[int]


class _MarketingReferralsSourceConfig(TypedDict):
    name: ReadOnly[str]
    mediums: ReadOnly[list[str]]
    campaigns: ReadOnly[list[str] | None]


class _MarketingReferralsConfig(TypedDict):
    sources: ReadOnly[list[_MarketingReferralsSourceConfig]]


class MarketingConfig(TypedDict):
    lists: ReadOnly[_MarketingListConfig]
    fields: ReadOnly[_MarketingFieldsConfig]
    referrals: ReadOnly[_MarketingReferralsConfig]


class ServiceConfig(TypedDict):
    reddit_post_submission_service: ReadOnly[RedditPostSubmissionServiceConfig]


class _PerStageControlConfig(TypedDict):
    change_subscription_enabled: ReadOnly[NotRequired[bool]]
    new_subscriptions_enabled: ReadOnly[NotRequired[bool]]
    resume_subscription_enabled: ReadOnly[NotRequired[bool]]
    sign_in_enabled: ReadOnly[NotRequired[bool]]
    sign_up_enabled: ReadOnly[NotRequired[bool]]


class ControlConfig(TypedDict):
    dev: ReadOnly[_PerStageControlConfig]
    beta: ReadOnly[_PerStageControlConfig]
    prod: ReadOnly[_PerStageControlConfig]


class _StaticAppConfig(TypedDict):
    access: ReadOnly[AccessConfig]
    control: ReadOnly[ControlConfig]
    indexing: ReadOnly[IndexingConfig]
    limits: ReadOnly[LimitsConfig]
    marketing: ReadOnly[MarketingConfig]
    pricing: ReadOnly[PricingConfig]
    service: ReadOnly[ServiceConfig]


class _PricingData(TypedDict):
    pricing_tier: ReadOnly[str | None]
    plan: ReadOnly[SubscriptionTypeLiteral]
    period: ReadOnly[PaymentPeriod]
    comp: ReadOnly[NotRequired[Literal[True]]]


class AppConfig(_StaticAppConfig):
    variant_id_to_pricing_data: ReadOnly[dict[str, _PricingData]]


AppConfigGetter = Callable[[], AppConfig]


class ConfigGetter:
    def __init__(
        self, config_bucket_name: str, config_filename: str = "full-config.json"
    ):
        self._s3_adapter = S3Adapter(config_bucket_name)
        self._config_filename = config_filename

    @cached(cache=TTLCache(maxsize=1, ttl=600), key=hashkey)
    def get_app_config(self) -> AppConfig:
        static_config = self._get_config_from_s3()

        return {
            **static_config,
            "variant_id_to_pricing_data": _build_variant_id_to_subscription_tier_map(
                static_config["pricing"]
            ),
        }

    def _get_config_from_s3(self) -> _StaticAppConfig:
        try:
            return json.loads(self._s3_adapter.read_file(self._config_filename))
        except Exception:
            logger.exception("Failed to load configuration from S3")
            raise ConfigurationLoadError


class AccessChecker:
    def __init__(self, *, blacklist: list[str] | None, whitelist: list[str] | None):
        self._blacklist = (
            {_clean_access_list_item(item) for item in blacklist} if blacklist else None
        )
        self._whitelist = (
            {_clean_access_list_item(item) for item in whitelist} if whitelist else None
        )

    def is_allowed(self, email_address: str):
        cleaned_email_address = _clean_access_list_item(email_address)
        if self._blacklist is not None and cleaned_email_address in self._blacklist:
            return False
        if self._whitelist is not None:
            return cleaned_email_address in self._whitelist
        return True

    @classmethod
    def from_config(cls, config: AppConfig, stage: str):
        try:
            access_config = config["access"]
        except KeyError:
            logger.error(
                "Missing access configuration, no users will be allowed to sign in"
            )
            return cls(blacklist=[], whitelist=[])
        blacklist = _get_access_blacklist(access_config, stage)
        whitelist = _get_access_whitelist(access_config, stage)
        return cls(blacklist=blacklist, whitelist=whitelist)


def _clean_access_list_item(item: str):
    return item.strip().lower()


def _get_access_whitelist(config: AccessConfig, stage: str) -> list[str] | None:
    try:
        whitelist = config["whitelist"]
    except KeyError:
        logger.error(
            "Missing whitelist in access configuration, no users will be allowed to sign in"
        )
        return []
    else:
        try:
            stage_whitelist = cast(list[str] | None, whitelist[stage])
        except KeyError:
            logger.error(
                "Missing whitelist for stage %s in access configuration, no users will be allowed to sign in"
            )
            return []
        else:
            return stage_whitelist


def _get_access_blacklist(config: AccessConfig, stage: str) -> list[str] | None:
    try:
        whitelist = config["blacklist"]
    except KeyError:
        logger.error("Missing blacklist in access configuration")
        return None
    else:
        try:
            stage_whitelist = cast(list[str] | None, whitelist[stage])
        except KeyError:
            logger.error("Missing blacklist for stage %s in access configuration")
            return None
        else:
            return stage_whitelist


def get_access_checker(config: AppConfig, stage: str):
    return AccessChecker.from_config(config, stage)


def get_reddit_blacklist(config: AppConfig):
    return frozenset(
        account.lower() for account in config["access"]["reddit_blacklist"]
    )


def get_plan_types(config: PricingConfig, category: PricingCategories):
    if category == "business":
        raise NotImplementedError
    return [plan["name"] for plan in config[category]["plans"]]


def get_buyable_plan_types(config: PricingConfig, category: PricingCategories):
    if category == "business":
        raise NotImplementedError
    return [plan["name"] for plan in config[category]["plans"] if plan["buyable"]]


def is_personal_subscription_plan_downgrade(
    config: PricingConfig,
    old_subscription: SubscriptionTypeLiteral,
    new_subscription: SubscriptionTypeLiteral,
):
    for item in get_plan_types(config, "personal"):
        # If we see the old subscription first, we know it must be an upgrade
        if item == old_subscription:
            return False
        if item == new_subscription:
            return True
    return False


def get_subreddit_autocomplete_indexing_period(config: AppConfig):
    return _get_indexing_hours(config["indexing"]["subreddit"]["autocomplete"])


def get_subreddit_metadata_indexing_period(config: AppConfig):
    return _get_indexing_hours(config["indexing"]["subreddit"]["metadata"])


def get_subreddit_posts_indexing_period(
    config: AppConfig,
) -> dict[ContentPeriod, timedelta]:
    post_index_periods = config["indexing"]["subreddit"]["posts"]
    return {
        ContentPeriod.ALL_TIME: _get_indexing_hours(post_index_periods["all_time"]),
        ContentPeriod.MONTH: _get_indexing_hours(post_index_periods["month"]),
        ContentPeriod.YEAR: _get_indexing_hours(post_index_periods["year"]),
    }


def _get_indexing_hours(friendly_period: str):
    hours_int = convert_friendly_interval_to_hours(friendly_period)
    return timedelta(hours=hours_int)


class ConfigurationLoadError(Exception):
    pass


class _Referral(TypedDict):
    source: ReadOnly[str | None]
    medium: ReadOnly[str | None]
    campaign: ReadOnly[str | None]


def normalize_and_validate_referral(
    config: AppConfig, source: str | None, medium: str | None, campaign: str | None
) -> _Referral:
    if source is None:
        return {"source": None, "medium": None, "campaign": None}

    referral_source_config = config["marketing"]["referrals"]["sources"]

    normalized_source = source.lower().strip()
    normalized_medium = medium.lower().strip() if medium is not None else None
    normalized_campaign = campaign.lower().strip() if campaign is not None else None

    matching_source = next(
        (
            config_item
            for config_item in referral_source_config
            if config_item["name"] == normalized_source
        ),
        None,
    )

    if matching_source is None:
        return {"source": None, "medium": None, "campaign": None}

    if normalized_medium is None or normalized_medium not in matching_source["mediums"]:
        normalized_medium = None

    if (
        matching_source["campaigns"] is not None
        and campaign not in matching_source["campaigns"]
    ):
        normalized_campaign = None

    return {
        "source": normalized_source,
        "medium": normalized_medium,
        "campaign": normalized_campaign,
    }


def _build_variant_id_to_subscription_tier_map(pricing_config: PricingConfig):
    variant_id_to_subscription_tier: dict[str, _PricingData] = {}
    for plan_name, per_stage in pricing_config["personal"]["prices"]["default"][
        "annual"
    ].items():
        variant_id_to_subscription_tier[per_stage["dev"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
        }
        variant_id_to_subscription_tier[per_stage["beta"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
        }
        variant_id_to_subscription_tier[per_stage["prod"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
        }
    for plan_name, per_stage in pricing_config["personal"]["prices"]["default"][
        "monthly"
    ].items():
        variant_id_to_subscription_tier[per_stage["dev"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
        }
        variant_id_to_subscription_tier[per_stage["beta"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
        }
        variant_id_to_subscription_tier[per_stage["prod"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
        }
    for plan_name, per_stage in pricing_config["personal"]["prices"]["complimentary"][
        "annual"
    ].items():
        variant_id_to_subscription_tier[per_stage["dev"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
            "comp": True,
        }
        variant_id_to_subscription_tier[per_stage["beta"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
            "comp": True,
        }
        variant_id_to_subscription_tier[per_stage["prod"]] = {
            "pricing_tier": None,
            "period": "annual",
            "plan": plan_name,
            "comp": True,
        }
    for plan_name, per_stage in pricing_config["personal"]["prices"]["complimentary"][
        "monthly"
    ].items():
        variant_id_to_subscription_tier[per_stage["dev"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
            "comp": True,
        }
        variant_id_to_subscription_tier[per_stage["beta"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
            "comp": True,
        }
        variant_id_to_subscription_tier[per_stage["prod"]] = {
            "pricing_tier": None,
            "period": "monthly",
            "plan": plan_name,
            "comp": True,
        }
    for pricing_tier_data in pricing_config["personal"]["prices"]["tiers"]:
        pricing_tier_name = pricing_tier_data["name"]
        for plan_name, per_stage in pricing_tier_data["prices"]["monthly"].items():
            variant_id_to_subscription_tier[per_stage["dev"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "monthly",
                "plan": plan_name,
            }
            variant_id_to_subscription_tier[per_stage["beta"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "monthly",
                "plan": plan_name,
            }
            variant_id_to_subscription_tier[per_stage["prod"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "monthly",
                "plan": plan_name,
            }
        for plan_name, per_stage in pricing_tier_data["prices"]["annual"].items():
            variant_id_to_subscription_tier[per_stage["dev"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "annual",
                "plan": plan_name,
            }
            variant_id_to_subscription_tier[per_stage["beta"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "annual",
                "plan": plan_name,
            }
            variant_id_to_subscription_tier[per_stage["prod"]] = {
                "pricing_tier": pricing_tier_name,
                "period": "annual",
                "plan": plan_name,
            }
    return variant_id_to_subscription_tier
