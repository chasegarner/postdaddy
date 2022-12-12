import hashlib
import hmac
import time
from typing import TypedDict


_THIRTY_MINUTES_IN_SECONDS = 60 * 30


class UcKeys(TypedDict):
    public_key: str
    secret_key: str


class _UploadRequestParameters(TypedDict):
    signature: str
    expire: int


class UcAuthorizer:
    def __init__(self, uc_keys: UcKeys):
        self._keys = uc_keys

    def get_signed_upload_parameters(self) -> _UploadRequestParameters:
        expiry_time = _make_expiry_time()
        signature = _generate_secure_signature(self._keys["secret_key"], expiry_time)

        return {"signature": signature, "expire": expiry_time}


def _make_expiry_time(interval: int = _THIRTY_MINUTES_IN_SECONDS):
    return int(time.time()) + interval


def _generate_secure_signature(secret_key: str, expire: int):
    return hmac.new(
        secret_key.encode("utf-8"), str(expire).encode("utf-8"), hashlib.sha256
    ).hexdigest()
