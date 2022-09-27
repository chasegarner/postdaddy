import enum
import logging
from typing import Any, Literal, Optional, TypedDict, cast

from .types import RequestData
from shared.subscription import SubscriptionManager


class InvoiceStatus(str, enum.Enum):
    DRAFT = "draft"
    OPEN = "open"
    PAID = "paid"
    UNCOLLECTIBLE = "uncollectible"
    VOID = "void"


class KnownBillingReason(str, enum.Enum):
    MANUAL = "manual"
    SUBSCRIPTION_CREATED = "subscription_create"
    SUBSCRIPTION_CONTINUE = "subscription_cycle"
    SUBSCRIPTION_UPDATED = "subscription_update"
    UPCOMING = "upcoming"
    BILLING_THRESHOLD_REACHED = "subscription_threshold"


class _AutomaticTax(TypedDict):
    enabled: bool
    status: Optional[str]


class _Period(TypedDict):
    start: int
    end: int


class _Plan(TypedDict):
    id: str
    object: Literal["plan"]
    active: bool
    aggregate_usage: Any
    amount: int
    amount_decimal: str
    billing_scheme: str
    created: int
    currency: str
    interval: str
    interval_count: int
    livemode: bool
    metadata: dict[str, Any]
    nickname: Optional[str]
    product: str
    tiers_mode: Any
    transform_usage: Any
    trial_period_days: Optional[int]
    usage_type: str


class _Recurring(TypedDict):
    aggregate_usage: Any
    interval: str
    interval_count: int
    trial_period_days: Optional[int]
    usage_type: str


class _Price(TypedDict):
    id: str
    object: Literal["price"]
    active: bool
    billing_scheme: str
    created: int
    currency: str
    custom_unit_amount: Any
    livemode: bool
    lookup_key: str
    metadata: dict[str, Any]
    nickname: Optional[str]
    product: int
    recurring: Optional[_Recurring]
    tax_behavior: str
    tiers_mode: Any
    transform_quantity: Any
    type: str
    unit_amount: int
    unit_amount_decimal: str


class _LineData(TypedDict):
    id: str
    object: Literal["line_item"]
    amount: int
    amount_excluding_tax: int
    currency: str
    description: str
    discount_amounts: list[Any]
    discountable: bool
    discounts: list[Any]
    livemode: bool
    metadata: dict[str, Any]  # SUBSCRIPTION METADATA APPEARS HERE
    period: _Period
    plan: _Plan
    price: _Price
    proration: bool
    protation_details: Any
    quantity: int
    subscription: str
    subscription_item: str
    tax_amounts: list[Any]
    tax_rates: list[Any]
    type: str
    unit_amount_excluding_tax: str


class _Lines(TypedDict):
    object: Literal["list"]
    data: list[_LineData]
    has_more: bool
    total_count: int
    url: str


class _InvoicePaidObject(TypedDict):
    id: str
    object: Literal["invoice"]
    account_country: str
    account_name: str
    account_tax_ids: Optional[list[str]]
    amount_due: int
    amount_paid: int
    amount_remaining: int
    application: Optional[str]
    application_fee_amount: Optional[int]
    attempt_count: int
    attempted: bool
    auto_advance: bool
    automatic_tax: _AutomaticTax
    billing_reason: KnownBillingReason
    charge: Optional[str]
    collection_method: str
    created: int
    currency: str
    custom_fields: Any
    customer: str
    customer_address: Any
    customer_email: Optional[str]
    customer_name: Optional[str]
    customer_phone: Optional[str]
    customer_shipping: Optional[str]
    customer_tax_exempt: str
    customer_tax_ids: list[str]
    default_payment_method: Optional[str]
    default_source: Optional[str]
    default_tax_rates: Any
    description: Optional[str]
    discount: Any
    discounts: list[str]
    due_date: Optional[int]
    ending_balance: int
    footer: Optional[str]
    from_invoice: Any
    hosted_invoice_url: str
    invoice_pdf: str
    last_finalization_error: Any
    latest_revision: Optional[str]
    lines: _Lines
    livemode: bool
    metadata: dict[str, Any]
    next_payment_attempt: Optional[int]
    number: Optional[str]
    on_behalf_of: Optional[str]
    paid: bool
    paid_out_of_band: bool
    payment_intent: str
    payment_settings: Any
    period_end: int
    period_start: int
    post_payment_credit_notes_amount: int
    pre_payment_credit_notes_amount: int
    quote: Optional[str]
    receipt_number: Optional[str]
    rendering_options: Any
    starting_balance: int
    statement_descriptor: Optional[str]
    status: InvoiceStatus
    status_transitions: Any
    subscription: str
    subtotal: int
    subtotal_excluding_tax: int
    tax: Optional[int]
    test_clock: Optional[str]
    total: int
    total_discount_amounts: list[Any]
    total_excluding_tax: int
    total_tax_amounts: list[Any]
    transfer_data: Any
    webhooks_delivered_at: Optional[int]


class _InvoicePaidData(TypedDict):
    object: _InvoicePaidObject


class InvoicePaidEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _InvoicePaidData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["invoice.paid"]


logger = logging.getLogger(__name__)


def handle(raw_event: dict[str, Any], subscription_manager: SubscriptionManager):
    event = cast(InvoicePaidEvent, raw_event)

    billing_reason = event["data"]["object"]["billing_reason"]

    if billing_reason == KnownBillingReason.SUBSCRIPTION_CREATED:
        subscription_metadata = event["data"]["object"]["lines"]["data"][0]["metadata"]
        price_metadata = event["data"]["object"]["lines"]["data"][0]["price"][
            "metadata"
        ]
        amount = event["data"]["object"]["lines"]["data"][0]["plan"]["amount"]
        subscription_id = event["data"]["object"]["subscription"]
        subscription_manager.write_subscription(
            principal_id=subscription_metadata["user_id"],
            stripe_subscription_id=subscription_id,
            type=price_metadata["tier"],
            duration=price_metadata["period"],
            amount=amount,
        )
    elif billing_reason == KnownBillingReason.SUBSCRIPTION_UPDATED:
        logger.info("Received subscription updated event; nothing to do")
    else:
        logger.error("Unhandled event %s", billing_reason)
