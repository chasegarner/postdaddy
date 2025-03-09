from time import time
from typing import Any, Final, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter
from shared.principal import Principal, ProxyPrincipal
from shared.user import UserManager
from shared.util import make_short_uuid


class _TempAuthRecord(TypedDict):
    auth_id: ReadOnly[str]
    entity_id: ReadOnly[str]
    user_id: ReadOnly[str]
    context_id: ReadOnly[str]
    ttl: ReadOnly[int]


_AUTH_ID_KEY_NAME: Final = "auth_id"
_CONTEXT_ID_KEY_NAME: Final = "context_id"
_ENTITY_ID_KEY_NAME: Final = "entity_id"
_SECONDS_IN_AN_HOUR: Final = 3600
_USER_ID_KEY_NAME: Final = "user_id"


class OauthAccountConnectionAdapter:
    def __init__(
        self, authorization_table_adapter: DynamoAdapter, user_manager: UserManager
    ):
        self._adapter = authorization_table_adapter
        self._user_manager = user_manager

    def write_auth_id_for_principal(self, principal: Principal):
        auth_id = _generate_temporary_auth_id()
        record: _TempAuthRecord = {
            _AUTH_ID_KEY_NAME: auth_id,
            _ENTITY_ID_KEY_NAME: principal.entity_id,
            _CONTEXT_ID_KEY_NAME: principal.context_id,
            _USER_ID_KEY_NAME: principal.user.id,
            "ttl": int(time()) + _SECONDS_IN_AN_HOUR,
        }
        self._adapter.write(record)
        return auth_id

    def get_principal_for_auth_id(self, auth_id: str) -> ProxyPrincipal | None:
        record = cast(
            _TempAuthRecord | None,
            self._adapter.read({"name": _AUTH_ID_KEY_NAME, "value": auth_id}),
        )

        if not record:
            return None

        return ProxyPrincipal(
            record[_ENTITY_ID_KEY_NAME],
            record[_CONTEXT_ID_KEY_NAME],
            self._user_manager.get_user(record[_USER_ID_KEY_NAME]),
        )


def _generate_temporary_auth_id():
    return make_short_uuid()


class InitiateConnectionError(Exception):
    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__("Not authorized to initiate new connections", *args, **kwargs)
