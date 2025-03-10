from datetime import timedelta
import logging
from typing import TYPE_CHECKING, Final, cast

from shared.aws.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.aws.lambda_types import (
    LambdaContext,
    LambdaEventBridgeEvent,
    verify_running_in_eventbridge,
)
from shared.aws.sqs import SqsAdapter
from shared.date import compute_local_date_bounds, now
from shared.environment import (  # default_type_error_handler,
    get_application_stage_name,
    require,
)
from shared.event_manager import EventManager
from shared.events.model import EventType
from shared.types import TOKEN_ROTATION_DIRECTIVE, SocialAccountTokenRotationRecord

if TYPE_CHECKING:
    from shared.events.account_token_rotation import RotateConnectionTokenEvent


_STAGE: Final = get_application_stage_name()


if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_SOCIAL_ACCOUNTS_TABLE_TOKEN_ROTATION_INDEX_NAME: Final = require(
    "SOCIAL_ACCOUNTS_TABLE_TOKEN_ROTATION_INDEX_NAME"
)
_EVENTS_QUEUE_URL: Final = require("EVENTS_QUEUE_URL")
_EVENTS_TABLE_NAME: Final = require("EVENTS_TABLE_NAME")
_INDEX_PARTITION_KEY_NAME: Final = "directive"
_INDEX_SORT_KEY_NAME: Final = "token_expiry_date"

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)


_social_accounts_table_adapter: Final = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_events_queue_adapter: Final = SqsAdapter(_EVENTS_QUEUE_URL)
_events_table_adapter: Final = DynamoAdapter(_EVENTS_TABLE_NAME)
_event_manager: Final = EventManager(_events_queue_adapter, _events_table_adapter)


@verify_running_in_eventbridge
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    event_iso_date = event["time"]
    logger.info(
        "Running AccountConnectionTokenRotationEnqueuerService at %s", event_iso_date
    )

    enqueuer = AccountConnectionTokenRotationEnqueuer(
        _social_accounts_table_adapter,
        _SOCIAL_ACCOUNTS_TABLE_TOKEN_ROTATION_INDEX_NAME,
        _event_manager,
    )

    enqueuer.enqueue_rotate_token_events()


class AccountConnectionTokenRotationEnqueuer:
    def __init__(
        self,
        social_accounts_adapter: DynamoAdapter,
        social_accounts_table_token_rotation_index_name: str,
        event_manager: EventManager,
    ):
        self._social_accounts_adapter = social_accounts_adapter
        self._social_accounts_table_token_rotation_index_name = (
            social_accounts_table_token_rotation_index_name
        )
        self._event_manager = event_manager

    def enqueue_rotate_token_events(self):
        start_date, end_date = _get_offset_iso_strings_for_day(timedelta(days=7))
        logger.info(
            "Looking for expiry date in-between %s and %s", start_date, end_date
        )
        records = self._query_for_expiring_tokens(start_date, end_date)
        logger.info("Found %s expiring token records", len(records))
        self._event_manager.batch_run_events(
            lambda event: event["payload"]["entity_id"],
            [_make_event(record) for record in records],
        )

    def _query_for_expiring_tokens(self, start_date: str, end_date: str):
        args = QueryArgsBuilder(
            {"name": _INDEX_PARTITION_KEY_NAME, "value": TOKEN_ROTATION_DIRECTIVE},
            index_name=self._social_accounts_table_token_rotation_index_name,
        ).between(_INDEX_SORT_KEY_NAME, start_date, end_date)
        matching_records = self._social_accounts_adapter.query_all(args)

        return cast(list[SocialAccountTokenRotationRecord], list(matching_records))


def _get_offset_iso_strings_for_day(offset: timedelta):
    today = now()
    today_start, _today_end = compute_local_date_bounds(
        0, today.year, today.month, today.day
    )
    end_day = now() + offset
    _end_day_start, end_day_end = compute_local_date_bounds(
        0, end_day.year, end_day.month, end_day.day
    )
    return today_start, end_day_end


def _make_event(record: SocialAccountTokenRotationRecord):
    event: RotateConnectionTokenEvent = {
        "event_type": EventType.ROTATE_CONNECTION_TOKEN,
        "payload": {
            "entity_id": record["id"],
            "context_id": "",
            "service": record["service"],
            "username": record["username"],
        },
    }
    return event
