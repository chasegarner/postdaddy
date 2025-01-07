import logging
import time
from typing import Final, ReadOnly, TypedDict

from pyuploadcare import Uploadcare

from shared.content import uc_types
from shared.date import get_iso_time_string
from shared.principal import Principal
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.simple_hmac import generate_hmac

_THIRTY_MINUTES_IN_SECONDS: Final = 60 * 30
_USER_TOKEN_SEPARATOR: Final = "_pls-sep_"  # noqa: S105

logger: Final = logging.getLogger(__name__)


class UcUploadRequestParameters(TypedDict):
    signature: ReadOnly[str]
    expire: ReadOnly[int]
    token: ReadOnly[str]


class UcAuthorizer:
    def __init__(self, uc_keys: uc_types.UcKeys, stage: str):
        self._keys = uc_keys
        self._stage = stage

    def get_signed_upload_parameters(
        self, principal: Principal
    ) -> UcUploadRequestParameters:
        expiry_time = _make_expiry_time()
        signature = generate_hmac(self._keys["secret_key"], str(expiry_time))
        user_token = self._make_user_id_token(principal)

        # This can be used to trace users who upload files via sketchy means (without the correct metadata)
        logger.info(
            'AUDIT: Upload signature "%s" generated for principal "%s"',
            signature,
            principal.id,
        )

        return {"signature": signature, "expire": expiry_time, "token": user_token}

    def validate_webhook_signature(self, webhook_body: str, signature: str):
        calculated_signature = generate_hmac(
            self._keys["signing_secret_key"], webhook_body
        )
        return signature == f"v1={calculated_signature}"

    def _make_user_id_token(self, principal: Principal):
        token = f"{self._stage}{_USER_TOKEN_SEPARATOR}{principal.id}{_USER_TOKEN_SEPARATOR}{principal.user.id}{_USER_TOKEN_SEPARATOR}{get_iso_time_string()}"
        return encrypt_and_b64_str(token, self._keys["stage_shared_enc_key"].encode())

    def get_id_key_and_uid_from_user_token(self, user_token: str):
        try:
            result = decrypt_and_ub64_str(
                user_token, self._keys["stage_shared_enc_key"].encode()
            )
        except Exception:
            logger.exception("Token decrypt failed")
            return None, None, None

        parts = result.split(_USER_TOKEN_SEPARATOR)

        if len(parts) != 4:
            logger.error("Not 4 parts: %s", parts)
            return None, None, None

        return parts[0], parts[1], parts[2]


def _make_expiry_time(interval: int = _THIRTY_MINUTES_IN_SECONDS):
    return int(time.time()) + interval


class UploadcareAdapter:
    def __init__(self, uc_keys: uc_types.UcKeys):
        self._uc_adapter = Uploadcare(uc_keys["public_key"], uc_keys["secret_key"])

    def delete_file(self, file_uuid: str):
        try:
            self._uc_adapter.delete_files([file_uuid])
        except Exception:
            logger.exception(
                "Failed to delete file with UUID %s from Uploadcare", file_uuid
            )
