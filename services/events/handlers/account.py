import logging

from shared.events.account import (
    SignUpCompletedEventPayload,
    SubscriptionCreatedPayload,
    SubscriptionDeletedPayload,
    UpdateUserSubscriptionPayload,
    UserEmailAddressUpdatedEventPayload,
    UserNameUpdatedEventPayload,
)
from shared.events.context import RunnerContext
from shared.events.model import EventType
from shared.marketing.model import MarketingTier

logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.UPDATE_USER_NAME: run_user_name_updated_event,
        EventType.UPDATE_USER_EMAIL_ADDRESS: run_user_email_address_updated_event,
        EventType.CONFIRM_EMAIL: run_email_address_confirmed_event,
        EventType.SUBSCRIPTION_CREATED: run_confirm_subscription_event,
        EventType.SUBSCRIPTION_DELETED: run_subscription_deleted_event,
        EventType.SUBSCRIBE_USER_TO_LIST: run_subscribe_user_to_list_event,
        EventType.UNSUBSCRIBE_USER_FROM_LIST: run_unsubscribe_user_from_list_event,
        EventType.SIGN_UP_COMPLETED: run_sign_up_completed_event,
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
    if user.marketing["contact_id"] is None:
        contact_id = context.contact_manager.add_user_as_contact(user)
        context.native_user_manager.unsafe_update_marketing_contact_id(user, contact_id)
    return True


def run_confirm_subscription_event(
    context: RunnerContext, user_id: str, event: SubscriptionCreatedPayload
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    context.native_user_manager.unsafe_update_marketing_tier(user, event["new_tier"])
    if user.email_verified:
        context.contact_manager.update_marketing_tier_for_user(user, event["new_tier"])
    else:
        # Subscriptions will be created by the underlying CONFIRM_EMAIL event
        context.user_manager.mark_email_address_as_verified(user)
    return True


def run_subscription_deleted_event(
    context: RunnerContext, user_id: str, event: SubscriptionDeletedPayload
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    new_tier = (
        MarketingTier.NONE if event["manual_cancelation"] else MarketingTier.RETARGETING
    )
    context.native_user_manager.unsafe_update_marketing_tier(user, new_tier)
    context.contact_manager.update_marketing_tier_for_user(user, new_tier)
    return True


def run_subscribe_user_to_list_event(
    context: RunnerContext, _user_id: str, event: UpdateUserSubscriptionPayload
) -> bool:
    context.contact_manager.subscribe_contact_to_list(
        event["contact_id"], event["marketing_tier"], event["email_type"]
    )
    return True


def run_unsubscribe_user_from_list_event(
    context: RunnerContext, _user_id: str, event: UpdateUserSubscriptionPayload
) -> bool:
    context.contact_manager.unsubscribe_contact_from_list(
        event["contact_id"], event["marketing_tier"], event["email_type"]
    )
    return True


def run_sign_up_completed_event(
    context: RunnerContext, user_id: str, event: SignUpCompletedEventPayload
) -> bool:
    context.customer_analytics_manager.add_sign_up(
        user_id=user_id,
        source=event["source"],
        medium=event["medium"],
        campaign=event["campaign"],
        email_address=event["email_address"],
        user_agent=event["user_agent"],
        ip=event["ip"],
        language=event["language"],
        timezone=event["timezone"],
        screen_x=event["screen_x"],
        screen_y=event["screen_y"],
        pixel_ratio=event["pixel_ratio"],
    )
    return True
