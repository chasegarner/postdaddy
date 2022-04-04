import base64
import json
from typing import Any

from cryptography.fernet import Fernet


KEY = b"qLrHAON6pvUVn7wUo_S1GlFJ5lacIHQnFtN8LUhlJS4="


def encrypt_and_b64_json(payload: dict[str, Any]):
    text = json.dumps(payload)
    encrypted = _encrypt(text.encode("utf-8"), KEY)
    return base64.b64encode(encrypted).decode("utf-8")


def decrypt_and_ub64_json(payload: str):
    payload_bytes = base64.b64decode(payload.encode("utf-8"))
    decrypted = _decrypt(payload_bytes, KEY)
    return json.loads(decrypted.decode("utf-8"))


def _encrypt(message: bytes, key: bytes) -> bytes:
    return Fernet(key).encrypt(message)


def _decrypt(token: bytes, key: bytes) -> bytes:
    return Fernet(key).decrypt(token)
