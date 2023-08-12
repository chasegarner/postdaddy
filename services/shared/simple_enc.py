import base64
from collections.abc import Mapping
import json
from typing import Any

from cryptography.fernet import Fernet


def encrypt_and_b64_str(payload: str, key: bytes):
    encrypted = _encrypt(payload.encode("utf-8"), key)
    return base64.b64encode(encrypted).decode("utf-8")


def encrypt_and_b64_json(payload: Mapping[str, Any], key: bytes):
    text = json.dumps(payload)
    return encrypt_and_b64_str(text, key)


def decrypt_and_ub64_str(payload: str, key: bytes):
    payload_bytes = base64.b64decode(payload.encode("utf-8"))
    decrypted = _decrypt(payload_bytes, key)
    return decrypted.decode("utf-8")


def decrypt_and_ub64_json(payload: str, key: bytes):
    return json.loads(decrypt_and_ub64_str(payload, key))


def _encrypt(message: bytes, key: bytes) -> bytes:
    return Fernet(key).encrypt(message)


def _decrypt(token: bytes, key: bytes) -> bytes:
    return Fernet(key).decrypt(token)
