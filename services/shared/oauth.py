from time import time
from typing import TypedDict, cast

from shared.dynamo import DynamoAdapter
from shared.util import make_short_uuid


class _AuthRecordUser(TypedDict):
    entity_id: str
    user_id: str


class _TempAuthRecord(_AuthRecordUser):
    auth_id: str
    ttl: int


_AUTH_ID_KEY_NAME = "auth_id"
_ENTITY_ID_KEY_NAME = "entity_id"
_SECONDS_IN_AN_HOUR = 3600
_USER_ID_KEY_NAME = "user_id"


class OauthAccountConnectionAdapter:
    def __init__(self, authorization_table_adapter: DynamoAdapter):
        self._adapter = authorization_table_adapter

    def write_auth_id_for_principal(self, entity_id: str, user_id: str):
        auth_id = _generate_temporary_auth_id()
        record: _TempAuthRecord = {
            _AUTH_ID_KEY_NAME: auth_id,
            _ENTITY_ID_KEY_NAME: entity_id,
            _USER_ID_KEY_NAME: user_id,
            "ttl": int(time()) + _SECONDS_IN_AN_HOUR,
        }
        self._adapter.write(record)
        return auth_id

    def get_principal_for_auth_id(self, auth_id: str) -> _AuthRecordUser | None:
        record = cast(
            _TempAuthRecord | None,
            self._adapter.read({"name": _AUTH_ID_KEY_NAME, "value": auth_id}),
        )

        if not record:
            return

        return {
            _ENTITY_ID_KEY_NAME: record[_ENTITY_ID_KEY_NAME],
            _USER_ID_KEY_NAME: record[_USER_ID_KEY_NAME],
        }


def _generate_temporary_auth_id():
    return make_short_uuid()
