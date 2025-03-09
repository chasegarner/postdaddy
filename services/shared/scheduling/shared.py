from typing import Final

from shared.all_posts import AllPostsType
from shared.aws.dynamo import DynamoKey
from shared.principal import SimplePrincipal

PARTITION_KEY_NAME: Final = "entity_id"
SORT_KEY_NAME: Final = "sort_key"


def encode_post_id(post: AllPostsType):
    prefix = _TYPE_TO_ENCODING_PREFIX[post["type"]]
    return f"{prefix}{post['id']}"


def decode_post_id(id_: str):
    prefix, short_post_id = id_[:1], id_[1:]
    type_ = _ENCODING_PREFIX_TO_TYPE[prefix]
    return f"{type_}_{short_post_id}"


_TYPE_TO_ENCODING_PREFIX: Final = {"standalone": "s"}

_ENCODING_PREFIX_TO_TYPE: Final = {
    value: key for key, value in _TYPE_TO_ENCODING_PREFIX.items()
}


def make_standalone_post_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {
        "name": PARTITION_KEY_NAME,
        "value": make_standalone_post_partition_key_value(principal),
    }


def make_standalone_post_partition_key_value(principal: SimplePrincipal):
    return principal.entity_id
