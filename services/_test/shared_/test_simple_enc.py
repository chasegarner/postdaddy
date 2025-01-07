from typing import Final

from shared import simple_enc

SAMPLE_KEY: Final = b"qLrHAON6pvUVn7wUo_S1GlFJ5lacIHQnFtN8LUhlJS4="


def test_input_output_equivalence():
    sample_payload = {"this": "that", "that": "other"}
    encrypted_payload = simple_enc.encrypt_and_b64_json(sample_payload, SAMPLE_KEY)
    assert (
        simple_enc.decrypt_and_ub64_json(encrypted_payload, SAMPLE_KEY)
        == sample_payload
    )
