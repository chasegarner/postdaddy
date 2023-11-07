import hashlib
import hmac


def validate_hmac(secret_key: str, message: str, supplied_hmac: str):
    computed_hmac = generate_hmac(secret_key, message)
    return hmac.compare_digest(computed_hmac, supplied_hmac)


def generate_hmac(secret_key: str, message: str):
    return hmac.new(
        secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256
    ).hexdigest()
