# pyright: reportPrivateUsage=false
# ruff: noqa: SLF001

import base64
import json
from typing import Any, Final, cast

import pytest

from shared import simple_enc, simple_hmac
from shared.pagination import (
    CursorError,
    CursorManager,
    CursorTypeError,
    DecryptionError,
    IntegrityError,
)

_TEST_ENC_KEY: Final = b"Pycu77ctvYmGgJGwveQvAEdGR1BOXQC3y7KQqtfREjk="
_TEST_HMAC_SECRET: Final = "test_hmac_secret"  # noqa: S105


@pytest.fixture
def cursor_manager():
    return CursorManager(_TEST_ENC_KEY, _TEST_HMAC_SECRET)


def test_encrypt_cursor(cursor_manager: CursorManager):
    cursor_payload = {"test": "value"}
    encrypted_cursor = cursor_manager.encrypt_cursor(cursor_payload)

    cursor_dict = simple_enc.decrypt_and_ub64_json(
        encrypted_cursor, cursor_manager._enc_key
    )
    assert simple_hmac.validate_hmac(
        cursor_manager._hmac_secret, cursor_dict["data"], cursor_dict["hmac"]
    )

    cursor_payload_str = base64.b64decode(cursor_dict["data"].encode()).decode()
    cursor_payload_dict = json.loads(cursor_payload_str)
    assert cursor_payload_dict == cursor_payload


def test_decrypt_cursor_success(cursor_manager: CursorManager):
    cursor_payload = {"test": "value"}
    encrypted_cursor = cursor_manager.encrypt_cursor(cursor_payload)

    decrypted_payload = cursor_manager.decrypt_cursor(
        encrypted_cursor, type(cursor_payload)
    )
    assert decrypted_payload == cursor_payload


@pytest.mark.parametrize(
    ("wrong_key", "wrong_secret", "expected_exception"),
    [
        (
            b"7vo10_T-I1B3K6Me72XsPosLDyTIAFPHs2u68aVRJ04=",
            _TEST_HMAC_SECRET,
            DecryptionError,
        ),
        (_TEST_ENC_KEY, "wrong_hmac_secret", IntegrityError),
    ],
)
def test_decrypt_cursor_with_wrong_keys(
    cursor_manager: CursorManager,
    wrong_key: bytes,
    wrong_secret: str,
    expected_exception: type[CursorError],
):
    cursor_payload = {"test": "value"}
    encrypted_cursor = cursor_manager.encrypt_cursor(cursor_payload)
    wrong_manager = CursorManager(wrong_key, wrong_secret)
    with pytest.raises(expected_exception):
        wrong_manager.decrypt_cursor(encrypted_cursor, type(cursor_payload))


def test_decrypt_cursor_wrong_cursor_structure(cursor_manager: CursorManager):
    # Create a cursor without a correct Cursor structure
    broken_cursor = {"broken": "cursor"}
    encrypted_cursor = simple_enc.encrypt_and_b64_json(
        broken_cursor, cursor_manager._enc_key
    )

    with pytest.raises(CursorTypeError):
        cursor_manager.decrypt_cursor(encrypted_cursor, dict)


def test_decrypt_cursor_wrong_payload(cursor_manager: CursorManager):
    # Create a cursor with payload that cannot be decoded
    encrypted_cursor = cursor_manager.encrypt_cursor(cast(Any, "non-decodable"))

    with pytest.raises(IntegrityError):
        cursor_manager.decrypt_cursor(encrypted_cursor, dict)


def test_decrypt_cursor_wrong_cast_type(cursor_manager: CursorManager):
    cursor_payload = {"test": "value"}
    encrypted_cursor = cursor_manager.encrypt_cursor(cursor_payload)

    # Attempt to cast the payload to a wrong type
    with pytest.raises(IntegrityError):
        cursor_manager.decrypt_cursor(encrypted_cursor, list)
