from typing import Final, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter, DynamoKey
from shared.principal import SimplePrincipal
from shared.thirdparty.imgvault.api import Imgvault, ImgvaultKey

_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
_ACCOUNT_TOKENS_SORT_KEY: Final = "tokens_imgvault"


class ImgvaultSecret(TypedDict):
    id: ReadOnly[str]
    secret: ReadOnly[str]


class _ImgvaultTokenRecord(TypedDict):
    id: ReadOnly[str]  # aka entity_id
    sk: ReadOnly[str]  # Should be in format f"tokens_{service}_{username}
    service: ReadOnly[str]
    username: ReadOnly[str]
    secret: ReadOnly[str]


class ImgvaultConnectionsAccessor:
    def __init__(
        self, *, broker_key: ImgvaultKey, social_accounts_table_adapter: DynamoAdapter
    ):
        self._broker_key = broker_key
        self._accounts_table_adapter = social_accounts_table_adapter

    def get_user_key(self, principal: SimplePrincipal):
        record = self._get_token_for_user(principal)

        if not record:
            key = self._get_initial_key(principal)
            self._write_token(principal, key)
            return key

        return ImgvaultKey(record["username"], record["secret"])

    def _get_token_for_user(self, principal: SimplePrincipal):
        record = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_tokens_sort_key()
        )
        return cast(_ImgvaultTokenRecord | None, record)

    def _get_initial_key(self, principal: SimplePrincipal):
        with Imgvault() as imgvault:
            response = imgvault.create_user(
                self._broker_key, principal.entity_id, "contact@postdaddy.com"
            )

        if response is None:
            error_message = "Could not generate credentials for user"
            raise AuthorizationError(error_message)

        user_data = response["user"]

        return ImgvaultKey(user_data["id"], user_data["secret"])

    def _write_token(self, principal: SimplePrincipal, key: ImgvaultKey):
        record: _ImgvaultTokenRecord = {
            _PARTITION_KEY_NAME: _make_partition_key_value(principal),
            _SORT_KEY_NAME: _make_tokens_sort_key_value(),
            "service": "imgvault",
            "username": key.id,
            "secret": key.secret,
        }

        self._accounts_table_adapter.write(record)


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": _make_partition_key_value(principal)}


def _make_partition_key_value(principal: SimplePrincipal):
    return principal.entity_id


def _make_tokens_sort_key() -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_tokens_sort_key_value()}


def _make_tokens_sort_key_value():
    return f"{_ACCOUNT_TOKENS_SORT_KEY}"


class AuthorizationError(Exception):
    pass
