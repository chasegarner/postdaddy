import logging
from typing import Final, ReadOnly, TypedDict

from aws_lambda_powertools import Tracer

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent
from shared.aws.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.config import ConfigGetter, MarketingConfig
from shared.environment import get_application_stage_name, require
from shared.marketing.model import MarketingEmailType
from shared.user import NativeUserManager

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)
tracer: Final = Tracer(service="UcHookService")

_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")


class _List(TypedDict):
    id: ReadOnly[int]
    name: ReadOnly[str]


class _Contact(TypedDict):
    id: ReadOnly[int]
    email: ReadOnly[str]
    ip: ReadOnly[str]
    fields: ReadOnly[dict[int, str]]


class UnsubscriptionMessage:
    def __init__(self, payload: dict[str, list[str]]):
        self._data = {
            field_name: field_items[0] for field_name, field_items in payload.items()
        }
        self.type = self._data["type"]
        self.date_time = self._data["date_time"]
        self.initiated_from = self._data["initiated_from"]
        self.initiated_by = self._data["initiated_by"]
        self.account_id = self._data["account_id"]

    @property
    def list(self):
        list_0: _List = {
            "id": int(self._data["list[0][id]"]),
            "name": self._data["list[0][name]"],
        }
        return list_0

    @property
    def contact(self):
        contact: _Contact = {
            "id": int(self._data["contact[id]"]),
            "email": self._data["contact[email]"],
            "ip": self._data["contact[ip]"],
            "fields": dict(_get_fields(self._data)),
        }
        return contact


def _get_fields(data: dict[str, str]):
    current = 1
    while True:
        try:
            yield current, data[f"contact[fields][{current}]"]
        except KeyError:
            break
        current += 1


_user_manager: Final = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config


def _validate_hook(_message: Message):
    # TODO: This is a security flaw
    return True


def _resolve_route(message: Message):
    target = message.get_string_attribute("Path")
    if target is None:
        logger.info("Could not find webhook event type in message payload")
        return None

    resolved_path = f"/{target.removeprefix('/ac/')}"

    logger.info("Resolved route path is %s", resolved_path)

    tracer.put_annotation("operation", f"{resolved_path}")

    return resolved_path


route_resolver: Final = StringDictionaryRouteResolver(_resolve_route)
router: Final = SqsRouter(route_resolver, validator=_validate_hook)


@tracer.capture_lambda_handler
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    return router.run(event)


@router.route("/unsubscribe")
def synchronize_unsubscribe_user(message: Message):
    unsubscription = UnsubscriptionMessage(message.json_body)

    app_config = _get_app_config()

    user = unsubscription.contact
    user_id = user["fields"][app_config["marketing"]["fields"]["user_id"]]

    list_id = unsubscription.list["id"]

    logger.info(
        "Received an unsubscription request for user %s (%s) from list %s (source %s)",
        user_id,
        user["email"],
        list_id,
        unsubscription.initiated_by,
    )

    marketing_email_type = _get_marketing_email_type_for_list_id(
        app_config["marketing"], list_id
    )

    if marketing_email_type is None:
        return True

    user = _user_manager.get_user(user_id)
    _user_manager.unsafe_update_marketing_email_preference(
        user, marketing_email_type, enabled=False
    )

    return True


def _get_marketing_email_type_for_list_id(config: MarketingConfig, list_id: int):
    if list_id in {
        config["lists"]["leads_id"],
        config["lists"]["personal_customers_id"],
        config["lists"]["enterprise_customers_id"],
        config["lists"]["retargeting_id"],
    }:
        return MarketingEmailType.PRODUCT_OFFERS
    elif list_id == config["lists"]["product_updates_id"]:
        return MarketingEmailType.PRODUCT_UPDATES
    elif list_id == config["lists"]["product_feedback_id"]:
        return MarketingEmailType.PRODUCT_FEEDBACK
    return None


@router.route("/bounce")
def record_bounce(message: Message):
    logger.error("Bounce message is %s", message.json_body)
    return True
