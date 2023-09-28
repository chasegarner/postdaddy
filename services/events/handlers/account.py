import logging

from shared.events.account import (
    UserEmailAddressUpdatedEventPayload,
    UserNameUpdatedEventPayload,
)
from shared.events.context import RunnerContext
from shared.events.model import EventType

logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.UPDATE_USER_NAME: run_user_name_updated_event,
        EventType.UPDATE_USER_EMAIL_ADDRESS: run_user_email_address_updated_event,
        EventType.CONFIRM_EMAIL: run_email_address_confirmed_event,
    }


def run_user_name_updated_event(
    context: RunnerContext, user_id: str, event: UserNameUpdatedEventPayload
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    if user.email_verified and user.marketing["contact_id"] is not None:
        context.contact_manager.update_contact_name(
            int(user.marketing["contact_id"]), event["name"]
        )
    return True


def run_user_email_address_updated_event(
    context: RunnerContext, user_id: str, event: UserEmailAddressUpdatedEventPayload
) -> bool:
    context.stripe_manager.update_customer_email_address(
        user_id, event["email_address"], "personal"
    )
    user = context.native_user_manager.get_user(user_id)
    if user.email_verified and user.marketing["contact_id"] is not None:
        context.contact_manager.update_contact_email_address(
            int(user.marketing["contact_id"]), event["email_address"]
        )
    return True


def run_email_address_confirmed_event(
    context: RunnerContext, user_id: str, _event: UserEmailAddressUpdatedEventPayload
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    contact_id = context.contact_manager.add_user_as_contact(user)
    context.native_user_manager.unsafe_update_marketing_contact_id(user, contact_id)
    return True
