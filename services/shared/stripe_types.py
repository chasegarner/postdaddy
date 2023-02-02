import enum
from typing import Any, Literal, Optional, TypedDict


class SimplePlan(TypedDict):
    id: str
    amount: int
    amount_decimal: str
    created: int
    metadata: dict[str, Any]
    product: str


class _FullPlan(SimplePlan):
    object: Literal["plan"]
    active: bool
    aggregate_usage: Any
    billing_scheme: str
    currency: str
    interval: str  # Use this instead of metadata?
    interval_count: int
    livemode: bool
    metadata: dict[str, Any]
    nickname: Optional[str]
    tiers_mode: Any
    transform_usage: Any
    trial_period_days: Optional[int]
    usage_type: str


class _PendingUpdateSubscriptionItem(TypedDict):
    id: str
    price: str


class PendingUpdate(TypedDict):
    expires_at: int
    subscription_items: list[_PendingUpdateSubscriptionItem]


class _Recurring(TypedDict):
    aggregate_usage: Any
    interval: str
    interval_count: int
    trial_period_days: Optional[int]
    usage_type: str


class Price(TypedDict):
    id: str
    object: Literal["price"]
    active: bool
    billing_scheme: str
    created: int
    currency: str
    custom_unit_amount: Optional[str]
    livemode: bool
    lookup_key: str
    metadata: dict[str, str]
    nickname: Optional[str]
    product: str
    recurring: Optional[_Recurring]
    tax_behavior: str
    tiers_mode: Optional[str]
    transform_quantity: Optional[int]
    type: str
    unit_amount: int
    unit_amount_decimal: str


class _SubscriptionItem(TypedDict):
    id: str
    object: Literal["subscription_item"]
    billing_thresholds: Any
    created: int
    metadata: dict[str, str]
    price: Price
    quantity: int
    subscription: str
    tax_rates: list[Any]


class _SubscriptionItems(TypedDict):
    object: Literal["list"]
    data: list[_SubscriptionItem]
    has_more: bool
    url: str


class Subscription(TypedDict):
    id: str
    cancel_at_period_end: bool
    current_period_end: int
    current_period_start: int
    customer: str
    default_payment_method: Optional[str]
    items: _SubscriptionItems
    latest_invoice: Optional[str]
    metadata: dict[str, Any]
    plan: _FullPlan
    pending_update: Optional[PendingUpdate]
    status: str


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
    plan: _FullPlan
    price: Price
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


class Invoice(TypedDict):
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


class Session(TypedDict):
    id: str
    object: Literal["checkout.session"]
    setup_intent: Optional[str]
    ...


class Customer(TypedDict):
    id: str
    object: Literal["customer"]
    address: Any
    balance: str
    created: int
    currency: str
    default_source: Any
    delinquent: bool
    description: str
    discount: Any
    email: Optional[str]
    invoice_prefix: str
    invoice_settings: Any
    livemode: bool
    metadata: dict[str, Any]
    name: Optional[str]
    next_invoice_sequence: int
    phone: Optional[str]
    preferred_locales: list[str]
    shipping: Any
    text_exempt: str
    test_clock: Any


class SetupIntent(TypedDict):
    id: str
    object: Literal["setup_intent"]
    customer: str
    metadata: dict[str, Any]
    payment_method: str
    ...


class _Wallet(TypedDict):
    type: str
    ...


class _Card(TypedDict):
    brand: str
    checks: Any
    country: str
    exp_month: int
    exp_year: int
    fingerprint: str
    funding: str
    generated_from: Any
    last4: str
    networks: Any
    three_d_secure_usage: Any
    wallet: Optional[_Wallet]


class PaymentMethod(TypedDict):
    id: str
    object: Literal["payment_method"]
    billing_details: Any
    customer: str
    metadata: dict[str, Any]
    type: str
    card: Optional[_Card]


class PaymentIntent(TypedDict):
    id: str
    object: Literal["payment_intent"]
    amount: int
    amount_capturable: int
    amount_details: Any
    amount_received: int
    application: Any
    application_fee_amount: Any
    canceled_at: Any
    cancellation_reason: Any
    capture_method: str
    client_secret: str
    confirmation_method: str
    created: int
    currency: str
    customer: Optional[str]
    description: Optional[str]
    invoice: Optional[str]
    last_payment_error: Any
    livemode: bool
    metadata: dict[str, Any]
    next_action: Any
    on_behalf_of: Any
    payment_method: Optional[str]
    payment_method_options: Any
    payment_method_types: list[str]
    processing: Any
    receipt_email: Optional[str]
    review: Any
    setup_future_usage: Any
    shipping: Any
    statement_descriptor: Optional[str]
    statement_descriptor_suffix: Optional[str]
    status: str
    transfer_data: Any
    transfer_group: Any
