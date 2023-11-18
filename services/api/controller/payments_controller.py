import logging

from shared.alerts import send_notification
from shared.config import AppConfigGetter, get_buyable_plan_types
from shared.error import (
    InvalidInputError,
    PermissionsError,
    PreconditionError,
    ServiceUnavaliableError,
)
from shared.event_manager import EventManager
from shared.events.account import ConversionConsideredEvent
from shared.events.model import EventType
from shared.lemonsqueezy.ls import (
    HighLevelLemonsqueezyAdapter,
    PaymentOperationInternalError,
    PaymentServiceUnavailableError,
)
from shared.payments.churn import ChurnCode, ChurnTracker
from shared.payments.price import PricingManager
from shared.principal import Principal
from shared.subscription import SubscriptionManager, SubscriptionPeriod
from shared.util import get_iso_time_string

logger = logging.getLogger(__name__)


class PaymentsController:
    def __init__(
        self,
        *,
        lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
        subscription_manager: SubscriptionManager,
        pricing_manager: PricingManager,
        churn_tracker: ChurnTracker,
        event_manager: EventManager,
        app_config_getter: AppConfigGetter,
        domain_name: str,
    ):
        self._lemonsqueezy_adapter = lemonsqueezy_adapter
        self._subscription_manager = subscription_manager
        self._pricing_manager = pricing_manager
        self._churn_tracker = churn_tracker
        self._event_manager = event_manager
        self._get_app_config = app_config_getter
        self._domain_name = domain_name

    def get_subscription_prices_and_features(self):
        app_config = self._get_app_config()
        price_data = self._pricing_manager.get_public_plan_user_facing_price_data(
            app_config["pricing"], category="personal"
        )
        all_plan_features = {
            plan_type: plan_features
            for plan_type, plan_features in app_config["limits"]["personal"].items()
            if plan_type in price_data["prices"]["annual"]
        }

        return price_data, all_plan_features

    def get_subscription_update_pricing_for_user(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.user.id)
        if subscription is None:
            raise NoSubscriptionError
        app_config = self._get_app_config()
        (
            price_data,
            buyable_caveat,
        ) = self._pricing_manager.get_personal_user_upgrade_pricing(
            app_config["pricing"], subscription.plan, subscription.pricing_tier
        )
        all_plan_features = {
            plan_type: plan_features
            for plan_type, plan_features in app_config["limits"]["personal"].items()
            if plan_type in price_data["prices"]["annual"]
        }

        return price_data, all_plan_features, buyable_caveat

    def get_subscription_checkout_url(
        self, principal: Principal, plan_name: str, billing_period: SubscriptionPeriod
    ):
        app_config = self._get_app_config()

        if plan_name not in get_buyable_plan_types(app_config["pricing"], "personal"):
            raise InvalidInputError("Invalid subscription type")

        existing_subscription = self._subscription_manager.get_subscription(
            principal.user.id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        current_variant_id = self._pricing_manager.get_current_variant_id(
            app_config["pricing"],
            pricing_category="personal",
            subscription_plan=plan_name,
            period=billing_period,
        )

        checkout_url = self._lemonsqueezy_adapter.create_checkout_for_subscription_variant(
            variant_id=int(current_variant_id),
            subscription_metadata={
                "entity_id": principal.user.id,
                "category": "personal",
                "comp": "false",
                "period": billing_period,
                "plan": plan_name,
                "initial_email": principal.user.email,
            },
            email=principal.user.email,
            success_redirect_url=f"https://app.{self._domain_name}/subscription/confirm",
        )

        event: ConversionConsideredEvent = {
            "event_type": EventType.CONVERSION_CONSIDERED,
            "payload": {"timestamp": get_iso_time_string()},
        }

        self._event_manager.run_event(principal.user.id, event)

        return checkout_url

    def get_complimentary_subscription_offer_details(self, principal: Principal):
        existing_subscription = self._subscription_manager.get_subscription(
            principal.user.id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not (
            comp := self._subscription_manager.get_complimentary_subscription_offer(
                principal.user.id
            )
        ):
            raise PermissionsError("Unavailable")

        app_config = self._get_app_config()

        normal_price = self._pricing_manager.get_price_for_product_type_and_tier(
            pricing_config=app_config["pricing"],
            pricing_category="personal",
            subscription_plan=comp["plan"],
            period=comp["period"],
            tier=None,
        )

        return {
            "subscription": {
                "plan": comp["plan"],
                "period": comp["period"],
                "features": app_config["limits"]["personal"][comp["plan"]],
            },
            "normal_price": normal_price,
        }

    def get_complimentary_subscription_checkout_url(self, principal: Principal):
        existing_subscription = self._subscription_manager.get_subscription(
            principal.user.id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not (
            comp := self._subscription_manager.get_complimentary_subscription_offer(
                principal.user.id
            )
        ):
            raise PermissionsError("Unavailable")

        app_config = self._get_app_config()

        comp_price = self._pricing_manager.get_raw_price_for_complimentary_subscription(
            pricing_config=app_config["pricing"],
            pricing_category="personal",
            subscription_plan=comp["plan"],
            period=comp["period"],
            tier=None,
        )

        return self._lemonsqueezy_adapter.create_checkout_for_subscription_variant(
            variant_id=int(comp_price["id"]),
            subscription_metadata={
                "entity_id": principal.user.id,
                "category": "personal",
                "comp": "false",
                "period": comp["period"],
                "plan": comp["plan"],
                "initial_email": principal.user.email,
            },
            email=principal.user.email,
            success_redirect_url=f"https://app.{self._domain_name}/subscription/confirm",
        )

    def is_subscription_active(self, principal: Principal):
        return (
            self._subscription_manager.get_subscription(principal.user.id) is not None
        )

    def get_payment_method(self, principal: Principal):
        return self._subscription_manager.get_subscription_card_info(principal.user.id)

    def get_next_update_price(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.user.id)
        if not subscription:
            raise NoSubscriptionError
        if (next_update := subscription.next) is None:
            return None
        if subscription.comp:
            price_func = (
                self._pricing_manager.get_raw_price_for_complimentary_subscription
            )
        else:
            price_func = self._pricing_manager.get_price_for_product_type_and_tier
        app_config = self._get_app_config()
        return price_func(
            pricing_config=app_config["pricing"],
            pricing_category="personal",
            subscription_plan=next_update["plan"]["value"],
            period=next_update["period"]["value"],
            tier=next_update.get("pricing_tier"),
        )

    def cancel_subscription(
        self, principal: Principal, churn_code: ChurnCode, feedback: str
    ):
        subscription_id = self._subscription_manager.get_subscription_id(
            principal.user.id
        )

        if not subscription_id:
            raise NoSubscriptionError

        # TODO: If there's a pending downgrade, revert it

        # TODO: Better exception handling
        self._lemonsqueezy_adapter.cancel_subscription(subscription_id)

        self._churn_tracker.record_churn_record(
            principal.entity_id, "personal", churn_code, feedback
        )

        send_notification(
            f"User {principal.user.email} ({principal.entity_id}) canceled their subscription"
        )

    def resume_subscription(self, principal: Principal):
        subscription_id = self._subscription_manager.get_subscription_id(
            principal.user.id
        )

        if not subscription_id:
            raise NoSubscriptionError

        # TODO: Better exception handling
        self._lemonsqueezy_adapter.resume_subscription(subscription_id)

        self._churn_tracker.nullify_churn_record(principal.entity_id)

        send_notification(
            f"User {principal.user.email} ({principal.entity_id}) restored their subscription"
        )

    def upgrade_subscription(self):
        # TODO: If there is a pending downgrade, revert it
        pass

    def get_update_payment_method_url(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.user.id)
        if not subscription:
            raise NoSubscriptionError
        try:
            return self._lemonsqueezy_adapter.get_update_payment_method_url(
                subscription.id
            )
        except PaymentServiceUnavailableError:
            raise ServiceUnavaliableError(
                "Could not connect to payment service, please try again later"
            )
        except PaymentOperationInternalError:
            # TODO: ALARM
            raise PreconditionError("Please try again later")

    def deny_complimentary_subscription_offer(self, principal: Principal):
        existing_subscription = self._subscription_manager.get_subscription(
            principal.user.id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not self._subscription_manager.get_complimentary_subscription_offer(
            principal.user.id
        ):
            raise PermissionsError("Unavailable")

        self._subscription_manager.revoke_complimentary_subscription_offer(
            principal.user.id
        )


class SubscriptionError(Exception):
    pass


class NoSubscriptionError(SubscriptionError):
    pass


class SubscriptionExistsError(SubscriptionError):
    pass
