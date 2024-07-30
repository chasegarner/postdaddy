import logging

from shared.config import normalize_and_validate_referral
from shared.events.account import (
    ConversionConsideredEventPayload,
    SignUpCompletedEventPayload,
    SubscriptionCreatedPayload,
    SubscriptionDeletedPayload,
    UpdateUserSubscriptionPayload,
    UserEmailAddressUpdatedEventPayload,
    UserNameUpdatedEventPayload,
)
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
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
        EventType.CONVERSION_CONSIDERED: run_conversion_considered_event,
    }


def run_user_name_updated_event(
    context: RunnerContext,
    user_id: str,
    event: UserNameUpdatedEventPayload,
    _event_info: EventInfo,
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    if user.email_verified and user.marketing["contact_id"] is not None:
        try:
            context.contact_manager.update_contact_name(
                int(user.marketing["contact_id"]), event["name"]
            )
        except Exception:
            logger.exception(
                "Failed to update a user's name in ActiveCampaign; user %s, contact_id %s, name %s",
                user_id,
                user.marketing["contact_id"],
                event["name"],
            )
            return False
    return True


def run_user_email_address_updated_event(
    context: RunnerContext,
    user_id: str,
    event: UserEmailAddressUpdatedEventPayload,
    _event_info: EventInfo,
) -> bool:
    # TODO: This could be a problem because all of these are re-run if one fails
    result = True
    try:
        context.lemonsqueezy_adapter.update_customer_email_address_if_exists(
            user_id, event["email_address"]
        )
    except Exception:
        result = False
        logger.exception(
            "Failed to update a user's email address in Lemonsqueezy; user %s (%s)",
            user_id,
            event["email_address"],
        )
    user = context.native_user_manager.get_user(user_id)
    if user.email_verified and user.marketing["contact_id"] is not None:
        try:
            context.customer_analytics_manager.update_email_address_for_user_id(
                user_id, event["email_address"]
            )
        except Exception:
            # Don't fail here because it's an internal system's issue
            logger.exception(
                "Failed to update the customer's active email address in the referral row; user %s (%s)",
                user_id,
                event["email_address"],
            )
        try:
            context.contact_manager.update_contact_email_address(
                int(user.marketing["contact_id"]), event["email_address"]
            )
        except Exception:
            result = False
            logger.exception(
                "Failed to update a user's email address in ActiveCampaign; user %s (%s), contact_id %s, contact_id",
                user_id,
                event["email_address"],
                user.marketing["contact_id"],
            )
    return result


def run_email_address_confirmed_event(
    context: RunnerContext,
    user_id: str,
    event: UserEmailAddressUpdatedEventPayload,
    _event_info: EventInfo,
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    if user.marketing["contact_id"] is None:
        try:
            contact_id = context.contact_manager.add_user_as_contact(user)
        except Exception:
            logger.exception(
                "Failed to create a contact for a user in ActiveCampaign; user %s (%s)",
                user_id,
                event["email_address"],
            )
            return False
        else:
            context.native_user_manager.unsafe_update_marketing_contact_id(
                user, contact_id
            )
    return True


def run_confirm_subscription_event(
    context: RunnerContext,
    user_id: str,
    event: SubscriptionCreatedPayload,
    _event_info: EventInfo,
) -> bool:
    result = True
    user = context.native_user_manager.get_user(user_id)
    if user.email_verified:
        try:
            context.contact_manager.update_marketing_tier_for_user(
                user, event["new_tier"]
            )
        except Exception:
            logger.exception(
                "Failed to update a user's marketing tier in ActiveCampaign on a subscription; user %s, contact_id %s",
                user_id,
                user.marketing["contact_id"],
            )
            result = False
        else:
            context.native_user_manager.unsafe_update_marketing_tier(
                user, event["new_tier"]
            )
    else:
        # Subscriptions will be created by the underlying CONFIRM_EMAIL event
        context.user_manager.mark_email_address_as_verified(user)

    # Once a user is enrolled in any subscription, they are no longer eligible for affiliate referrals
    context.user_manager.mark_user_as_referral_ineligible(user)

    try:
        context.customer_analytics_manager.mark_user_as_converted(
            user_id,
            subscription_plan=event["plan"],
            subscription_period=event["period"],
            subscription_category=event["category"],
            timestamp=event["timestamp"],
        )
    except Exception:
        logger.exception(
            "Failed to mark a user as converted in the customer analytics table; user %s",
            user_id,
        )

    return result


def run_subscription_deleted_event(
    context: RunnerContext,
    user_id: str,
    event: SubscriptionDeletedPayload,
    _event_info: EventInfo,
) -> bool:
    user = context.native_user_manager.get_user(user_id)
    new_tier = (
        MarketingTier.NONE if event["manual_cancelation"] else MarketingTier.RETARGETING
    )
    try:
        context.contact_manager.update_marketing_tier_for_user(user, new_tier)
    except Exception:
        logger.exception(
            "Failed to change a user's marketing tier in ActiveCampaign on subscription deletion; user %s",
            user_id,
        )
        return False
    else:
        context.native_user_manager.unsafe_update_marketing_tier(user, new_tier)
    return True


def run_subscribe_user_to_list_event(
    context: RunnerContext,
    user_id: str,
    event: UpdateUserSubscriptionPayload,
    _event_info: EventInfo,
) -> bool:
    try:
        context.contact_manager.subscribe_contact_to_list(
            event["contact_id"], event["marketing_tier"], event["email_type"]
        )
    except Exception:
        logger.exception(
            "Failed to subscribe a user to a list in ActiveCampaign; user %s, contact_id %s, email type %s",
            user_id,
            event["contact_id"],
            event["email_type"],
        )
        return False
    return True


def run_unsubscribe_user_from_list_event(
    context: RunnerContext,
    user_id: str,
    event: UpdateUserSubscriptionPayload,
    _event_info: EventInfo,
) -> bool:
    try:
        context.contact_manager.unsubscribe_contact_from_list(
            event["contact_id"], event["marketing_tier"], event["email_type"]
        )
    except Exception:
        logger.exception(
            "Failed to unsubscribe a user from a ActiveCampaign list; user %s, contact_id %s, email type %s",
            user_id,
            event["contact_id"],
            event["email_type"],
        )
        return False
    return True


def run_sign_up_completed_event(
    context: RunnerContext,
    user_id: str,
    event: SignUpCompletedEventPayload,
    _event_info: EventInfo,
) -> bool:
    config = context.config_getter()

    referral = normalize_and_validate_referral(
        config, event["source"], event["medium"], event["campaign"]
    )

    if referral["medium"] == "cpc" and event["term"] is not None:
        term = event["term"]
    else:
        term = None

    try:
        context.customer_analytics_manager.add_sign_up(
            user_id=user_id,
            source=referral["source"],
            medium=referral["medium"],
            campaign=referral["campaign"],
            term=term,
            email_address=event["email_address"],
            user_agent=event["user_agent"],
            ip=event["ip"],
            language=event["language"],
            timezone=event["timezone"],
            screen_x=event["screen_x"],
            screen_y=event["screen_y"],
            pixel_ratio=event["pixel_ratio"],
            creation_timestamp=event["creation_timestamp"],
            marketing_opt_in=event["marketing_opt_in"],
            using_social=event["using_social"],
        )
    except Exception:
        logger.exception(
            "Failed to record a referral for user %s (%s)",
            user_id,
            event["email_address"],
        )
        logger.error(event)
    return True


def run_conversion_considered_event(
    context: RunnerContext,
    user_id: str,
    event: ConversionConsideredEventPayload,
    _event_info: EventInfo,
) -> bool:
    try:
        context.customer_analytics_manager.mark_visit_to_purchase_page(
            user_id, event["timestamp"]
        )
    except Exception:
        logger.exception("Failed to mark a conversion attempt for user %s", user_id)

    return True
