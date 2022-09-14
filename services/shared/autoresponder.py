# AutoResponder will have to be context-agnostic
# It will also have to only be enabled in a single Agent account to prevent
# race conditions where double messages might be sent.

from typing import Iterator, Literal, Optional, Union, cast
from typing_extensions import TypedDict

from praw import models as praw_models  # type: ignore

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.events.context import RunnerContext
from shared.events.model import EventCore, EventType
from shared.reddit.accessor import get_praw_via_accessor
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.util import compute_rounded_date_with_offset, now


MAXIMUM_REPLY_AUTO_RESPONDERS_PER_REDDIT_ACCOUNT = 20
# Includes "all" + "nsfw" + message autoresponders
MAXIMUM_TOTAL_AUTO_RESPONDERS = MAXIMUM_REPLY_AUTO_RESPONDERS_PER_REDDIT_ACCOUNT + 3
AUTO_RESPONDER_KEY_PREFIX = "autoresponder_"
THIRTY_MINUTES_IN_SECONDS = 60 * 30


AutoResponderType = Literal["dm", "reply"]
PostReplyMode = Literal["all", "nsfw", "include"]  # "all" can have exclusions


class EnrollmentEventPayload(TypedDict):
    account: str


class EnrollmentEvent(
    EventCore[EnrollmentEventPayload, Literal[EventType.REGISTER_AUTORESPONDER]]
):
    pass


class DmRecord(TypedDict):
    message_id: str
    from_user: str


class ReplyRecord(TypedDict):
    message_id: str
    from_user: str
    subreddit: str
    nsfw_subreddit: bool


MessageRecord = Union[DmRecord, ReplyRecord]


class _BaseRecord(TypedDict):
    principal_id: str
    sort_key: str


class AccountControlRecordPayload(TypedDict):
    last_processed_timestamp: int
    fully_enrolled: bool
    principal_id: str
    sort_key: str


class AccountControlRecord(
    EventCore[AccountControlRecordPayload, Literal[EventType.AUTORESPONDER]]
):
    pass


class _AutoReply(_BaseRecord):
    message_template: str
    enabled: bool


class DmAutoReply(_AutoReply):
    type: Literal["dm"]


class _PostReplyAutoReply(_AutoReply):
    type: Literal["reply"]
    subject_template: str
    # sort_key: {autoresponder_TYPE}


class AllPostReplyAutoReply(_PostReplyAutoReply):
    mode: Literal["all"]


class NsfwPostReplyAutoReply(_PostReplyAutoReply):
    mode: Literal["nsfw"]


class IncludePostReplyAutoReply(_PostReplyAutoReply):
    mode: Literal["include"]
    include: set[str]


PostReplyAutoReply = Union[
    AllPostReplyAutoReply, NsfwPostReplyAutoReply, IncludePostReplyAutoReply
]
AutoResponderRecord = Union[DmAutoReply, PostReplyAutoReply]


class AutoRespondRecord(_BaseRecord):
    replied_date: int
    via: str  # (DM or subreddit/post)


class ConversationRecord:
    # This is the ONLY global table in the design so far.
    sender: str
    sendee: str


class AutoResponder:

    # Perform everything in batches to reduce DynamoDB API call overhead

    def __init__(
        self,
        table_name: str,
        reddit_secret: RedditSecret,
        reddit_connections_accessor: RedditConnectionsAccessor,
    ):
        self._table_adapter = DynamoAdapter(table_name)
        self._reddit_secret = reddit_secret
        self._reddit_connections_accessor = reddit_connections_accessor

    def enroll_account(self, enrollment_event: EnrollmentEvent):
        pass

    def run(self, control_record: AccountControlRecordPayload):
        if not control_record["fully_enrolled"]:
            # Update the next run timestamp and exit while enrollment is computed
            self._update_control_record(control_record)
            return

        principal_id = control_record["principal_id"]
        account = control_record["sort_key"]

        new_messages = list(
            self._get_all_new_messages(
                principal_id, account, control_record["last_processed_timestamp"]
            )
        )

        if not new_messages:
            return

        messages_to_reply_to = self._filter_eligible_messages(account, new_messages)
        autoresponders = self._get_autoresponders_for_user(principal_id)  # type: ignore

        for message in messages_to_reply_to:  # type: ignore
            # self._send_message(message, autoresponders)
            pass

        self._record_interactions(
            account, [message.author.name for message in messages_to_reply_to]
        )

        # bump last seen timestamp
        # bump next run timestamp

    def _get_all_new_messages(self, principal_id: str, account: str, last_runtime: int):
        inbox = get_praw_via_accessor(
            reddit_secret=self._reddit_secret,
            accessor=self._reddit_connections_accessor,
            principal_id=principal_id,
            account_name=account,
        ).inbox
        all_messages: Iterator[Union[praw_models.Message, praw_models.Comment]] = inbox.all()  # type: ignore
        for message in all_messages:
            if message.created_utc < last_runtime:
                break
            yield message

    def _filter_eligible_messages(
        self,
        account: str,
        messages: list[Union[praw_models.Comment, praw_models.Message]],
    ):
        users = [message.author.name for message in messages]
        users_already_messaged = self._get_users_with_previous_interaction(
            account, users
        )
        messages_to_reply_to = [
            message
            for message in messages
            if message.author.name not in users_already_messaged
        ]
        # TODO a user could have commented and messaged within the time frame, only send one message to this user
        # TODO check for restricted users
        return messages_to_reply_to

    def _get_users_with_previous_interaction(self, account: str, users: list[str]):
        previous_interactions = self._table_adapter.batch_read(
            [{"principal_id": account, "sort_key": user} for user in users]
        )
        previous_interactions = cast(list[AutoRespondRecord], previous_interactions)
        return set([record["sort_key"] for record in previous_interactions])

    def _record_interactions(self, account: str, accounts_messaged: list[str]):
        self._table_adapter.batch_write(
            [
                {"principal_id": account, "sort_key": account_messaged}
                for account_messaged in accounts_messaged
            ]
        )

    def _is_restricted_user(self, receiver: str, subreddit: str):
        # Moderators, admins, auto-mods
        pass

    def _has_messaged_user(self, sender: str, receiver: str):
        pass

    def _send_message(self):
        pass

    def respond_to_new_messages(
        self, messages: Iterator[Union[praw_models.Message, praw_models.Comment]]
    ):
        pass

    def _enroll_user(self, type: AutoResponderType):
        # control_record: AutoResponderRecord = self._build_dm_control_record(principal_id, )
        pass

    # def update_configuration(self, principal_id: str, autoresponder_config: AutoResponderConfig):
    #     pass

    def _enroll_user_in_dm_autoreplies(self, principal_id: str, message_template: str):
        record: DmAutoReply = {
            "type": "dm",
            "principal_id": principal_id,
            "sort_key": f"{AUTO_RESPONDER_KEY_PREFIX}dm",
            "message_template": message_template,
            "enabled": True,
        }
        self._table_adapter.write_strict(
            {"name": "principal_id", "value": record["principal_id"]},
            {"name": "sort_key", "value": record["sort_key"]},
            record,
        )
        # enqueue_enrollment_message

    # def _build_reply_control_record(self, principal_id: str, message_template: str, subject_template: str, mode: PostReplyMode, select_list: Optional[list[str]]):
    #     record: PostReplyAutoReply = {
    #         "type": "reply",
    #         "principal_id": principal_id,
    #         "sort_key": f"{AUTO_RESPONDER_KEY_PREFIX}reply",
    #         "message_template": message_template,
    #         "enabled": True,
    #         "subject_template": subject_template,
    #         "mode": mode,
    #         "select_list": select_list
    #     }
    #     self._table_adapter.write_strict({"name": "principal_id", "value": record["principal_id"]}, {"name": "sort_key", "value": record["sort_key"]}, record)
    #     # enqueue_enrollment_message

    def _get_autoresponders_for_user(
        self, principal_id: str
    ) -> list[AutoResponderRecord]:
        query = QueryArgsBuilder(
            {"name": "principal_id", "value": principal_id},
            limit=MAXIMUM_TOTAL_AUTO_RESPONDERS,
        )
        records = self._table_adapter.query(
            query.begins_with("sort_key", AUTO_RESPONDER_KEY_PREFIX)
        )["Items"]
        return cast(list[AutoResponderRecord], records)

    def _update_control_record(
        self,
        control_record: AccountControlRecordPayload,
        last_seen_timestamp: Optional[int] = None,
    ):
        self._table_adapter.update(
            {"name": "principal_id", "value": control_record["principal_id"]},
            {"name": "sort_key", "value": control_record["sort_key"]},
            {"next_fire_date": _get_next_fire_date()},
        )


def _get_next_fire_date():
    return compute_rounded_date_with_offset(
        now(), offset_in_seconds=THIRTY_MINUTES_IN_SECONDS
    )


def run_autoresponder_enrollment_event(
    context: RunnerContext, principal_id: str, enrollment_event: EnrollmentEvent
):
    AutoResponder(
        context.autoresponder_table_name,
        context.reddit_secret,
        context.reddit_account_accessor,
    ).enroll_account(enrollment_event)
    return True


def run_scheduled_autoresponder_event(
    context: RunnerContext,
    principal_id: str,
    control_record: AccountControlRecordPayload,
):
    AutoResponder(
        context.autoresponder_table_name,
        context.reddit_secret,
        context.reddit_account_accessor,
    ).run(control_record)
    return True


EVENT_TYPES = Union[AccountControlRecord, EnrollmentEvent]


def register_event_types():
    return {
        EventType.REGISTER_AUTORESPONDER: run_autoresponder_enrollment_event,
        EventType.AUTORESPONDER: run_scheduled_autoresponder_event,
    }
