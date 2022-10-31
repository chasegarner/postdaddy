from shared.autoresponder import (
    AccountControlRecordPayload,
    AutoResponder,
    EnrollmentEvent,
)
from shared.events.context import RunnerContext
from shared.events.model import EventType


def register_event_types():
    return {
        EventType.REGISTER_AUTORESPONDER: run_autoresponder_enrollment_event,
        EventType.AUTORESPONDER: run_scheduled_autoresponder_event,
    }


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
