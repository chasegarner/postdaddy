import logging

from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


def update_cached_card_info(
    subscription: LemonsqueezySubscriptionWithRelationships,
    subscription_manager: SubscriptionManager,
):
    subscription_manager.update_subscription_card_info(
        subscription["id"],
        brand=subscription["attributes"]["card_brand"],
        last4=subscription["attributes"]["card_last_four"],
    )
