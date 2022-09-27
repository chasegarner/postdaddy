from shared.stripe import StripeManager
from shared.subscription import SubscriptionManager


def update_cached_card_info(
    subscription_id: str,
    new_payment_method_id: str,
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    payment_method = stripe_manager.get_payment_method(new_payment_method_id)
    if card := payment_method.get("card"):
        wallet = card.get("wallet")
        subscription_manager.update_subscription_card_info(
            subscription_id,
            brand=card["brand"],
            last4=card["last4"],
            expiry_month=card["exp_month"],
            expiry_year=card["exp_year"],
            country=card["country"],
            wallet_type=wallet["type"] if wallet else None,
        )
