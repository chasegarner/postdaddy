import hashlib
import hmac
import time

from shared.content import uc_types


_THIRTY_MINUTES_IN_SECONDS = 60 * 30


class UcAuthorizer:
    def __init__(self, uc_keys: uc_types.UcKeys):
        self._keys = uc_keys

    def get_signed_upload_parameters(self) -> uc_types.UcUploadRequestParameters:
        expiry_time = _make_expiry_time()
        signature = _generate_secure_signature(
            self._keys["secret_key"], str(expiry_time)
        )

        return {"signature": signature, "expire": expiry_time}

    def validate_webhook_signature(self, webhook_body: str, signature: str):
        calculated_signature = _generate_secure_signature(
            self._keys["signing_secret_key"], webhook_body
        )
        return signature == f"v1={calculated_signature}"


def _make_expiry_time(interval: int = _THIRTY_MINUTES_IN_SECONDS):
    return int(time.time()) + interval


def _generate_secure_signature(secret_key: str, message: str):
    return hmac.new(
        secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256
    ).hexdigest()
