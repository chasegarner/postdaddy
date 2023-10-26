from enum import StrEnum


class MarketingTier(StrEnum):
    LEAD = "lead"
    PERSONAL = "personal"
    ENTERPRISE = "enterprise"
    RETARGETING = "retargeting"
    NONE = "none"


class MarketingEmailType(StrEnum):
    PRODUCT_UPDATES = "product_updates"
    PRODUCT_OFFERS = "product_offers"
    PRODUCT_FEEDBACK = "product_feedback"
