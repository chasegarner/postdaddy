import base64
from collections.abc import Mapping
import json
from typing import Any, ReadOnly, TypedDict, TypeVar

from shared import simple_enc, simple_hmac
from shared.tc import trycast

_T = TypeVar("_T")


class Cursor(TypedDict):
    data: ReadOnly[str]
    hmac: ReadOnly[str]


class CursorManager:
    def __init__(self, enc_key: bytes, hmac_secret: str):
        self._enc_key = enc_key
        self._hmac_secret = hmac_secret

    def encrypt_cursor(self, cursor_payload: Mapping[str, Any]):
        cursor_text = json.dumps(cursor_payload)
        cursor_data = base64.b64encode(cursor_text.encode()).decode()
        cursor_hmac = simple_hmac.generate_hmac(self._hmac_secret, cursor_data)

        completed_cursor: Cursor = {"data": cursor_data, "hmac": cursor_hmac}

        return simple_enc.encrypt_and_b64_json(completed_cursor, self._enc_key)

    def decrypt_cursor(self, raw_cursor: str, type_: type[_T]) -> _T:
        try:
            cursor = simple_enc.decrypt_and_ub64_json(raw_cursor, self._enc_key)
        except Exception:
            raise DecryptionError

        cursor = trycast(Cursor, cursor)
        if cursor is None:
            raise CursorTypeError

        hmac_correct = simple_hmac.validate_hmac(
            self._hmac_secret, cursor["data"], cursor["hmac"]
        )

        if not hmac_correct:
            raise IntegrityError

        try:
            cursor_payload = base64.b64decode(cursor["data"].encode("utf-8"))
        except Exception:
            raise IntegrityError

        cursor_payload_mapping = json.loads(cursor_payload)
        cursor_payload_mapping = trycast(type_, cursor_payload_mapping)
        if not cursor_payload_mapping:
            raise IntegrityError

        return cursor_payload_mapping


class CursorError(Exception):
    pass


class CursorTypeError(CursorError):
    pass


class DecryptionError(CursorError):
    pass


class IntegrityError(CursorError):
    pass
