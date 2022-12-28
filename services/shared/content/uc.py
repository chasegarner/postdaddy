import hashlib
import hmac
import logging
import time
from typing import TypedDict

from pyuploadcare import Uploadcare

from shared.content import uc_types
from shared.principal import Principal
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.util import get_iso_time_string


_THIRTY_MINUTES_IN_SECONDS = 60 * 30
_USER_TOKEN_SEPARATOR = "_pls-sep_"

logger = logging.getLogger(__name__)


class UcUploadRequestParameters(TypedDict):
    signature: str
    expire: int
    token: str


class UcAuthorizer:
    def __init__(self, uc_keys: uc_types.UcKeys, enc_key: bytes):
        self._keys = uc_keys
        self._enc_key = enc_key

    def get_signed_upload_parameters(
        self, principal: Principal
    ) -> UcUploadRequestParameters:
        expiry_time = _make_expiry_time()
        signature = _generate_secure_signature(
            self._keys["secret_key"], str(expiry_time)
        )
        user_token = self._make_user_id_token(principal)

        # This can be used to trace users who upload files via sketchy means (without the correct metadata)
        logger.info(
            'AUDIT: Upload signature "%s" generated for principal "%s", user "%s"',
            signature,
            principal.id_key,
            principal.user.email,
        )

        return {"signature": signature, "expire": expiry_time, "token": user_token}

    def validate_webhook_signature(self, webhook_body: str, signature: str):
        calculated_signature = _generate_secure_signature(
            self._keys["signing_secret_key"], webhook_body
        )
        return signature == f"v1={calculated_signature}"

    def _make_user_id_token(self, principal: Principal):
        token = f"{principal.id_key}{_USER_TOKEN_SEPARATOR}{principal.user_id}{_USER_TOKEN_SEPARATOR}{get_iso_time_string()}"
        return encrypt_and_b64_str(token, self._enc_key)

    def get_id_key_and_uid_from_user_token(self, user_token: str):
        try:
            result = decrypt_and_ub64_str(user_token, self._enc_key)
        except:
            logger.exception("Token decrypt failed")
            return None, None

        parts = result.split(_USER_TOKEN_SEPARATOR)

        if len(parts) != 3:
            logger.error("Not 3 parts: %s", parts)
            return None, None

        return parts[0], parts[1]


def _make_expiry_time(interval: int = _THIRTY_MINUTES_IN_SECONDS):
    return int(time.time()) + interval


def _generate_secure_signature(secret_key: str, message: str):
    return hmac.new(
        secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256
    ).hexdigest()


class UcDeleter:
    def __init__(self, uc_keys: uc_types.UcKeys):
        self._uc_adapter = Uploadcare(uc_keys["public_key"], uc_keys["secret_key"])

    def delete_file(self, file_uuid: str):
        try:
            self._uc_adapter.delete_files([file_uuid])
        except Exception:
            logger.exception(
                "Failed to delete file with UUID %s from Uploadcare", file_uuid
            )
