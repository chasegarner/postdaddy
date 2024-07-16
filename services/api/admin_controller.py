from typing import Literal

from shared.config import AppConfigGetter, get_buyable_plan_types
from shared.date import DateRange, get_datetime_from_iso_string
from shared.emails import EmailSender
from shared.error import ConflictError, InvalidInputError, ResourceNotFoundError
from shared.internal_analytics.customers import CustomerAnalyticsManager
from shared.subscription import SubscriptionManager, SubscriptionPeriod
from shared.user import UserDoesNotExistError, UserManager


class AdminController:
    def __init__(
        self,
        customer_analytics_manager: CustomerAnalyticsManager,
        user_manager: UserManager,
        subscription_manager: SubscriptionManager,
        email_sender: EmailSender,
        config_getter: AppConfigGetter,
        domain_name: str,
    ):
        self._customer_analytics_manager = customer_analytics_manager
        self._user_manager = user_manager
        self._subscription_manager = subscription_manager
        self._email_sender = email_sender
        self._get_app_config = config_getter
        self._domain_name = domain_name

    def get_matching_email_or_entity_id(self, email_or_entity_id: str):
        user = self._get_user_by_email_or_entity_id(email_or_entity_id)

        if "@" in email_or_entity_id:
            return user.id

        return user.email

    def _get_user_by_email_or_entity_id(self, email_or_entity_id: str):
        if "@" in email_or_entity_id:
            try:
                user = self._user_manager.get_user_by_email_address(email_or_entity_id)
            except UserDoesNotExistError as e:
                raise UserNotFoundError from e
            return user

        try:
            user = self._user_manager.get_user(email_or_entity_id)
        except UserDoesNotExistError as e:
            raise UserNotFoundError from e
        return user

    def ban_user(self, email_or_entity_id: str):
        user = self._get_user_by_email_or_entity_id(email_or_entity_id)
        self._user_manager.ban_user(user)
        return user.email

    def unban_user(self, email_or_entity_id: str):
        user = self._get_user_by_email_or_entity_id(email_or_entity_id)
        self._user_manager.unban_user(user)
        return user.email

    def get_customer_referrals(
        self,
        *,
        start_date: str,
        end_date: str,
        source: str | None,
        status: Literal["lead", "conversion"] | None,
        conversion_considered: bool | None,
        campaigns: list[str] | None,
        mediums: list[str] | None,
        countries: list[str] | None,
        continents: list[str] | None,
    ):
        return self._customer_analytics_manager.get_sign_ups(
            source=source,
            # TODO: There is no validation on start_date and end_date to make sure that they're ISO strings
            date_range=DateRange(
                get_datetime_from_iso_string(start_date),
                get_datetime_from_iso_string(end_date),
            ),
            status=status,
            purchase_considered=conversion_considered,
            campaigns=campaigns,
            mediums=mediums,
            countries=countries,
            continents=continents,
        )

    def admin_grant_complimentary_subscription_offer(
        self,
        grantee_email_address: str,
        plan_name: str,
        billing_period: SubscriptionPeriod,
    ):
        try:
            user = self._user_manager.get_user_by_email_address(grantee_email_address)
        except UserDoesNotExistError as e:
            error_message = f'No user with email address "{grantee_email_address}"'
            raise ResourceNotFoundError(error_message) from e

        if plan_name not in get_buyable_plan_types(
            self._get_app_config()["pricing"], "personal"
        ):
            error_message = f'Plan type "{plan_name}" is not buyable'
            raise InvalidInputError(error_message)

        existing_offer = (
            self._subscription_manager.get_complimentary_subscription_offer(user.id)
        )

        if existing_offer:
            error_message = "An offer has already been granted to the user"
            raise ConflictError(error_message)

        self._subscription_manager.write_complimentary_subscription_offer(
            user.id, plan_name, billing_period
        )

        self._email_sender.enqueue_email(
            template={"type": "complimentary-subscription"},
            recipient_email=grantee_email_address,
            recipient_name=user.name,
            config_set_name="Notification",
        )

    def admin_revoke_complimentary_subscription_offer(self, revokee_email_address: str):
        try:
            user = self._user_manager.get_user_by_email_address(revokee_email_address)
        except UserDoesNotExistError as e:
            error_message = f'No user with email address "{revokee_email_address}"'
            raise ResourceNotFoundError(error_message) from e

        self._subscription_manager.revoke_complimentary_subscription_offer(
            user.id,
        )

    def admin_lock_user_to_pricing_tier(self, grantee_email_address: str, tier: str):
        try:
            user = self._user_manager.get_user_by_email_address(grantee_email_address)
        except UserDoesNotExistError as e:
            error_message = f'No user with email address "{grantee_email_address}"'
            raise ResourceNotFoundError(error_message) from e

        # TODO: Validate pricing tier instead of freeform input
        if tier != "introductory":
            error_message = "Invalid pricing tier"
            raise RuntimeError(error_message)

        self._subscription_manager.lock_user_to_subscription_tier(user.id, tier)

    def admin_remove_user_from_pricing_tier_lock(self, revokee_email_address: str):
        try:
            user = self._user_manager.get_user_by_email_address(revokee_email_address)
        except UserDoesNotExistError as e:
            error_message = f'No user with email address "{revokee_email_address}"'
            raise ResourceNotFoundError(error_message) from e

        self._subscription_manager.revoke_subscription_tier_lock(user.id)


class UserNotFoundError(Exception):
    pass
