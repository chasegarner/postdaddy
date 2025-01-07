from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)
from shared.lemonsqueezy.objects.price import LemonsqueezyPriceWithRelationships


class _LemonsqueezyVariantAttributes(TypedDict):
    product_id: ReadOnly[int]
    name: ReadOnly[str]
    slug: ReadOnly[str]
    description: ReadOnly[str]
    has_license_keys: ReadOnly[bool]
    license_activation_limit: ReadOnly[int]
    is_license_limit_unlimited: ReadOnly[bool]
    license_length_value: ReadOnly[int]
    license_length_unit: ReadOnly[Literal["days", "months", "years"]]
    is_license_length_unlimited: ReadOnly[bool]
    sort: ReadOnly[int]
    status: ReadOnly[Literal["pending", "draft", "published"]]
    status_formatted: ReadOnly[str]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class LemonsqueezyVariant(TypedDict):
    type: ReadOnly[Literal["variants"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyVariantAttributes]


class _LemonsqueezyVariantRelationships(
    TypedDict(
        "_LemonsqueezyVariantRelationshipsHyphenatedAttributes",
        {
            "price-model": ReadOnly[LemonsqueezyRelationshipLinksItem],
        },
    )
):
    product: ReadOnly[LemonsqueezyRelationshipLinksItem]
    files: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyVariantWithRelationships(LemonsqueezyVariant):
    relationships: ReadOnly[_LemonsqueezyVariantRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]


# TODO: This doesn't account for the added data field under
# data->relationships->price-model->data
class LemonsqueezyVariantWithPriceModel(LemonsqueezyVariantWithRelationships):
    included: ReadOnly[list[LemonsqueezyPriceWithRelationships]]
