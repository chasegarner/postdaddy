from datetime import timedelta
import logging
from typing import cast

import boto3

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.sqs import SqsAdapter
from shared.types import (
    LambdaContext,
    LambdaEventBridgeEvent,
    SocialAccountExpirationRecord,
    verify_running_in_eventbridge,
)
from shared.util import (  # default_type_error_handler,
    compute_local_date_bounds,
    now,
    require,
)

_STAGE = require("STAGE")


if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_SOCIAL_ACCOUNTS_TABLE_NAME = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_EMAIL_QUEUE_URL = require("EMAIL_QUEUE_URL")
_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sk"

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


_social_accounts_table_adapter = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_email_queue_adapter = SqsAdapter(_EMAIL_QUEUE_URL)


@verify_running_in_eventbridge
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    event_iso_date = event["time"]
    logger.info(
        "Running Account Connection Expiry Reminder Service for %s", event_iso_date
    )

    enqueuer = AccountConnectionExpiryReminderEnqueuer(
        _social_accounts_table_adapter, _email_queue_adapter
    )

    enqueuer.enqueue_one_week_reminder_emails()
    enqueuer.enqueue_three_day_reminder_emails()


class AccountConnectionExpiryReminderEnqueuer:
    def __init__(
        self, social_accounts_adapter: DynamoAdapter, email_queue_adapter: SqsAdapter
    ):
        self._social_accounts_adapter = social_accounts_adapter
        self._email_queue_adapter = email_queue_adapter

    def enqueue_one_week_reminder_emails(self):
        start_date, end_date = _get_offset_iso_strings_for_day(timedelta(days=7))
        self._query_matching_accounts(start_date, end_date)

    def enqueue_three_day_reminder_emails(self):
        start_date, end_date = _get_offset_iso_strings_for_day(timedelta(days=3))
        self._query_matching_accounts(start_date, end_date)

    def _query_matching_accounts(self, start_date: str, end_date: str):
        args = QueryArgsBuilder(
            {"name": _PARTITION_KEY_NAME, "value": "expiry"},
        ).between(_SORT_KEY_NAME, start_date, end_date)
        matching_records = self._social_accounts_adapter.query_all(args)

        return cast(list[SocialAccountExpirationRecord], list(matching_records))


def _get_offset_iso_strings_for_day(offset: timedelta):
    today = now() + offset
    return compute_local_date_bounds(0, today.year, today.month, today.day)
