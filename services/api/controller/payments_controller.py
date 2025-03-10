from datetime import timedelta
import logging
from typing import TYPE_CHECKING, Final, Literal, TypedDict

from shared.alerts import send_notification
from shared.config import (
    AppConfigGetter,
    PaymentPeriod,
    PersonalLimits,
    get_buyable_plan_types,
    is_personal_subscription_plan_downgrade,
)
from shared.date import get_datetime_from_iso_string, get_iso_time_string, now
from shared.error import (
    InvalidInputError,
    PermissionsError,
    PreconditionError,
    ServiceUnavaliableError,
)
from shared.event_manager import (
    EventAlreadyEnqueuedError,
    EventManager,
    EventNotFoundError,
)
from shared.events.model import EventType
from shared.lemonsqueezy.ls import (
    HighLevelLemonsqueezyAdapter,
    PaymentOperationInternalError,
    PaymentServiceUnavailableError,
    SimplePrice,
)
from shared.payments.churn import ChurnCode, ChurnTracker
from shared.payments.price import PricingManager
from shared.principal import Principal
from shared.subscription import Subscription, SubscriptionManager, SubscriptionPeriod
from shared.types import EffectiveApplicationStageName

if TYPE_CHECKING:
    from shared.events.account import ConversionConsideredEvent
    from shared.events.subscription import SubscriptionDowngradedEvent


logger: Final = logging.getLogger(__name__)


class _CompOfferSubscription(TypedDict):
    plan: str
    period: PaymentPeriod
    features: PersonalLimits


class CompOfferDetails(TypedDict):
    subscription: _CompOfferSubscription
    normal_price: SimplePrice


class _PriceUpdatePreview(TypedDict):
    amount: int
    currency: str


class _DowngradePreviewUpdateSubscriptionResponse(TypedDict):
    type: Literal["downgrade"]
    preview: Literal[True]
    updated: Literal[False]
    effective_date: str | None
    total: _PriceUpdatePreview


class _DowngradeAppliedUpdateSuscriptionResponse(TypedDict):
    type: Literal["downgrade"]
    preview: Literal[False]
    updated: Literal[True]
    applies: Literal["immediate", "scheduled"]


_DowngradeUpdateSubscriptionResponse = (
    _DowngradePreviewUpdateSubscriptionResponse
    | _DowngradeAppliedUpdateSuscriptionResponse
)


class _RestorePreviewUpdateSubscriptionResponse(TypedDict):
    type: Literal["restore"]
    updated: Literal[False]
    preview: Literal[True]


class _RestoreAppliedUpdateSubscriptionResponse(TypedDict):
    type: Literal["restore"]
    updated: Literal[True]
    preview: Literal[False]


_RestoreUpdateSubscriptionResponse = (
    _RestoreAppliedUpdateSubscriptionResponse
    | _RestorePreviewUpdateSubscriptionResponse
)


class _UpgradePreviewUpdateSubscriptionResponse(TypedDict):
    type: Literal["upgrade"]
    updated: Literal[False]
    preview: Literal[True]
    total: _PriceUpdatePreview


class _UpgradeAppliedUpdateSubscriptionResponse(TypedDict):
    type: Literal["upgrade"]
    updated: Literal[True]
    preview: Literal[False]


_UpgradeUpdateSubscriptionResponse = (
    _UpgradeAppliedUpdateSubscriptionResponse
    | _UpgradePreviewUpdateSubscriptionResponse
)


UpdateSubscriptionResponse = (
    _DowngradeUpdateSubscriptionResponse
    | _RestoreUpdateSubscriptionResponse
    | _UpgradeUpdateSubscriptionResponse
)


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
        stage_name: EffectiveApplicationStageName,
    ):
        self._lemonsqueezy_adapter = lemonsqueezy_adapter
        self._subscription_manager = subscription_manager
        self._pricing_manager = pricing_manager
        self._churn_tracker = churn_tracker
        self._event_manager = event_manager
        self._get_app_config = app_config_getter
        self._domain_name = domain_name
        self._stage_name: EffectiveApplicationStageName = stage_name

    def get_subscription_prices_and_features(self, principal: Principal | None):
        app_config = self._get_app_config()

        if (
            principal is not None
            and (
                tier := self._subscription_manager.get_subscription_tier_lock(
                    principal.entity_id
                )
            )
            is not None
        ):
            try:
                price_data = self._pricing_manager.get_tier_locked_price_data(
                    app_config["pricing"], pricing_tier=tier
                )
            except Exception:
                raise SubscriptionLockedTierError
        else:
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
        subscription = self._subscription_manager.get_subscription(principal.entity_id)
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

        if not app_config["control"][self._stage_name].get(
            "new_subscriptions_enabled", True
        ):
            raise SubscriptionFeatureDisabledError

        if plan_name not in get_buyable_plan_types(app_config["pricing"], "personal"):
            error_message = "Invalid subscription type"
            raise InvalidInputError(error_message)

        existing_subscription = self._subscription_manager.get_subscription(
            principal.entity_id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if (
            tier := self._subscription_manager.get_subscription_tier_lock(
                principal.entity_id
            )
        ) is not None:
            current_variant_id = self._pricing_manager.get_locked_tier_variant_id(
                app_config["pricing"],
                pricing_category="personal",
                subscription_plan=plan_name,
                tier=tier,
                period=billing_period,
            )
            if current_variant_id is None:
                raise SubscriptionLockedTierError
        else:
            current_variant_id = self._pricing_manager.get_current_variant_id(
                app_config["pricing"],
                pricing_category="personal",
                subscription_plan=plan_name,
                period=billing_period,
            )

        checkout_url = self._lemonsqueezy_adapter.create_checkout_for_subscription_variant(
            entity_id=principal.entity_id,
            variant_id=current_variant_id,
            subscription_metadata={
                "entity_id": principal.entity_id,
                "category": "personal",
            },
            email=principal.user.email,
            success_redirect_url=f"https://app.{self._domain_name}/subscription/confirm",
        )

        event: ConversionConsideredEvent = {
            "event_type": EventType.CONVERSION_CONSIDERED,
            "payload": {"timestamp": get_iso_time_string()},
        }

        self._event_manager.run_event(
            principal.entity_id, event, retry_config={"max_retries": 3}
        )

        return checkout_url

    def get_complimentary_subscription_offer_details(
        self, principal: Principal
    ) -> CompOfferDetails:
        existing_subscription = self._subscription_manager.get_subscription(
            principal.entity_id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not (
            comp := self._subscription_manager.get_complimentary_subscription_offer(
                principal.entity_id
            )
        ):
            error_message = "Unavailable"
            raise PermissionsError(error_message)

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
        app_config = self._get_app_config()

        if not app_config["control"][self._stage_name].get(
            "new_subscriptions_enabled", True
        ):
            raise SubscriptionFeatureDisabledError

        existing_subscription = self._subscription_manager.get_subscription(
            principal.entity_id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not (
            comp := self._subscription_manager.get_complimentary_subscription_offer(
                principal.entity_id
            )
        ):
            error_message = "Unavailable"
            raise PermissionsError(error_message)

        app_config = self._get_app_config()

        comp_price = self._pricing_manager.get_raw_price_for_complimentary_subscription(
            pricing_config=app_config["pricing"],
            pricing_category="personal",
            subscription_plan=comp["plan"],
            period=comp["period"],
            tier=None,
        )

        return self._lemonsqueezy_adapter.create_checkout_for_subscription_variant(
            entity_id=principal.entity_id,
            variant_id=comp_price["id"],
            subscription_metadata={
                "entity_id": principal.entity_id,
                "category": "personal",
            },
            email=principal.user.email,
            success_redirect_url=f"https://app.{self._domain_name}/subscription/confirm",
        )

    def is_subscription_active(self, principal: Principal):
        return (
            self._subscription_manager.get_subscription(principal.entity_id) is not None
        )

    def get_payment_method(self, principal: Principal):
        return self._subscription_manager.get_subscription_card_info(
            principal.entity_id
        )

    def get_next_update_price(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.entity_id)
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
        subscription = self._subscription_manager.get_subscription(principal.entity_id)

        if not subscription:
            raise NoSubscriptionError

        self._check_if_too_close_to_billing_date(subscription)
        self._delete_downgrade_event_if_exists(subscription)

        # TODO: Better exception handling
        self._lemonsqueezy_adapter.cancel_subscription(subscription.id)

        self._churn_tracker.record_churn_record(
            principal.entity_id, "personal", churn_code, feedback
        )

        send_notification(
            f"User {principal.user.email} ({principal.entity_id}) canceled their subscription"
        )

    def resume_subscription(self, principal: Principal):
        app_config = self._get_app_config()

        if not app_config["control"][self._stage_name].get(
            "resume_subscription_enabled", True
        ):
            raise SubscriptionFeatureDisabledError

        subscription = self._subscription_manager.get_subscription(principal.entity_id)

        if not subscription:
            raise NoSubscriptionError

        self._check_if_too_close_to_billing_date(subscription)

        # TODO: Better exception handling
        self._lemonsqueezy_adapter.resume_subscription(subscription.id)

        self._churn_tracker.nullify_churn_record(principal.entity_id)

        send_notification(
            f"User {principal.user.email} ({principal.entity_id}) restored their subscription"
        )

    def update_subscription(
        self,
        principal: Principal,
        *,
        plan_name: str,
        billing_period: SubscriptionPeriod,
        client_provided_current_plan_name: str,
        client_provided_current_billing_period: SubscriptionPeriod,
        confirm: bool,
    ) -> UpdateSubscriptionResponse:
        # TODO: It is absolutely INSANE that this doesn't have an explicit return type
        app_config = self._get_app_config()

        if not app_config["control"][self._stage_name].get(
            "change_subscription_enabled", True
        ):
            raise SubscriptionFeatureDisabledError

        if plan_name not in get_buyable_plan_types(app_config["pricing"], "personal"):
            error_message = "Invalid subscription type"
            raise InvalidInputError(error_message)

        existing_subscription = self._subscription_manager.get_subscription(
            principal.entity_id
        )

        if not existing_subscription:
            raise NoSubscriptionError

        if confirm and (
            client_provided_current_billing_period != existing_subscription.period
            or client_provided_current_plan_name != existing_subscription.plan
        ):
            raise SubscriptionReferenceOutOfDateError

        if (next_subscription := existing_subscription.next) and (
            next_subscription["period"]["value"] == billing_period
            and next_subscription["plan"]["value"] == plan_name
        ):
            error_message = "Selected subscription already has the same plan and period"
            raise InvalidInputError(error_message)

        is_downgrade = False
        is_plan_downgrade = False
        is_period_downgrade = False

        if existing_subscription.period == "annual" and billing_period == "monthly":
            is_downgrade = True
            is_period_downgrade = True
        if is_personal_subscription_plan_downgrade(
            app_config["pricing"], existing_subscription.plan, plan_name
        ):
            is_downgrade = True
            is_plan_downgrade = True

        price = self._pricing_manager.get_price_for_product_type_and_tier(
            pricing_config=app_config["pricing"],
            pricing_category="personal",
            subscription_plan=plan_name,
            period=billing_period,
            tier=existing_subscription.pricing_tier,
        )

        if confirm:
            self._check_if_too_close_to_billing_date(existing_subscription)

        is_reversion = (
            existing_subscription.plan == plan_name
            and existing_subscription.period == billing_period
        )

        if is_reversion:
            if confirm:
                self._delete_downgrade_event_if_exists(existing_subscription)
                self._subscription_manager.clear_staged_downgrade(principal.entity_id)
                send_notification(
                    f"User {principal.user.email} ({principal.entity_id}) has reverted their staged subscription downgrade"
                )
                return {
                    "updated": True,
                    "preview": False,
                    "type": "restore",
                }
            else:
                return {
                    "updated": False,
                    "preview": True,
                    "type": "restore",
                }

        if is_downgrade:
            immediate_change = now() > get_datetime_from_iso_string(
                existing_subscription.billing_date
            ) - timedelta(minutes=30)
            if confirm:
                self._delete_downgrade_event_if_exists(existing_subscription)

                if immediate_change:
                    self._lemonsqueezy_adapter.downgrade_subscription(
                        existing_subscription.id, price["id"]
                    )
                else:
                    event_run_time = get_datetime_from_iso_string(
                        existing_subscription.billing_date
                    ) - timedelta(minutes=25)
                    subscription_downgrade_event: SubscriptionDowngradedEvent = {
                        "event_type": EventType.SUBSCRIPTION_DOWNGRADED,
                        "payload": {
                            "subscription_id": existing_subscription.id,
                            "new_variant_id": price["id"],
                        },
                    }
                    downgrade_event_lookup_key = (
                        self._event_manager.schedule_single_event(
                            principal.entity_id,
                            subscription_downgrade_event,
                            event_run_time,
                            retry_config={
                                "max_retries": 2,
                                "strategy": {
                                    "type": "exp",
                                    "maximum_delay_in_minutes": 5,
                                    "minimum_delay_in_minutes": 1,
                                },
                            },
                        )
                    )
                    self._subscription_manager.prepare_subscription_downgrade(
                        existing_subscription.id,
                        plan_name,
                        billing_period,
                        price["id"],
                        downgrade_event_lookup_key,
                        plan_downgrade=is_plan_downgrade,
                        period_downgrade=is_period_downgrade,
                    )
                send_notification(
                    f"User {principal.user.email} ({principal.entity_id}) has downgraded their subscription"
                )
                # TODO: Differentiate between scheduled and immediate
                return {
                    "updated": True,
                    "preview": False,
                    "applies": "immediate" if immediate_change else "scheduled",
                    "type": "downgrade",
                }
            else:
                return {
                    "updated": False,
                    "preview": True,
                    "type": "downgrade",
                    "effective_date": (
                        None if immediate_change else existing_subscription.billing_date
                    ),
                    "total": {
                        "amount": price["amount"],
                        "currency": price["currency"],
                    },
                }

        if confirm:
            self._delete_downgrade_event_if_exists(existing_subscription)
            self._lemonsqueezy_adapter.upgrade_subscription(
                existing_subscription.id, price["id"]
            )
            send_notification(
                f"User {principal.user.email} ({principal.entity_id}) has upgraded their subscription"
            )
            return {
                "updated": True,
                "preview": False,
                "type": "upgrade",
            }
        else:
            return {
                "updated": False,
                "preview": True,
                "type": "upgrade",
                "total": {
                    "amount": price["amount"],
                    "currency": price["currency"],
                },
            }

    def _delete_downgrade_event_if_exists(self, subscription: Subscription):
        if (
            not subscription.staged_downgrade
            or not subscription.downgrade_event_lookup_key
        ):
            return

        try:
            self._event_manager.delete_scheduled_event(
                subscription.owner, subscription.downgrade_event_lookup_key
            )
        except EventAlreadyEnqueuedError:
            raise SubscriptionUpdateInProgressError
        except EventNotFoundError:
            logger.warning(
                "Scheduled downgrade event not found for subscription %s",
                subscription.id,
            )

    def _check_if_too_close_to_billing_date(self, existing_subscription: Subscription):
        if now() > get_datetime_from_iso_string(
            existing_subscription.billing_date
        ) - timedelta(minutes=5):
            raise SubscriptionBillingDateReachedError

    def get_update_payment_method_url(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.entity_id)
        if not subscription:
            raise NoSubscriptionError
        try:
            return self._lemonsqueezy_adapter.get_update_payment_method_url(
                subscription.id
            )
        except PaymentServiceUnavailableError:
            error_message = (
                "Could not connect to payment service, please try again later"
            )
            raise ServiceUnavaliableError(error_message)
        except PaymentOperationInternalError:
            # TODO: ALARM
            error_message = "Please try again later"
            raise PreconditionError(error_message)

    def deny_complimentary_subscription_offer(self, principal: Principal):
        existing_subscription = self._subscription_manager.get_subscription(
            principal.entity_id
        )
        if existing_subscription is not None:
            raise SubscriptionExistsError

        if not self._subscription_manager.get_complimentary_subscription_offer(
            principal.entity_id
        ):
            error_message = "Unavailable"
            raise PermissionsError(error_message)

        self._subscription_manager.revoke_complimentary_subscription_offer(
            principal.user.id
        )


class SubscriptionError(Exception):
    pass


class NoSubscriptionError(SubscriptionError):
    pass


class SubscriptionExistsError(SubscriptionError):
    pass


class SubscriptionBillingDateReachedError(SubscriptionError):
    pass


class SubscriptionUpdateInProgressError(SubscriptionError):
    pass


class SubscriptionReferenceOutOfDateError(SubscriptionError):
    pass


class SubscriptionLockedTierError(SubscriptionError):
    pass


class SubscriptionFeatureDisabledError(SubscriptionError):
    pass
