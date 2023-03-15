import functools
import logging
from typing import Any

logger = logging.getLogger(__name__)


KNOWN_KEYS = {
    # Dev Keys
    "+AY97HJSywuDA34XJKpLfgbsO7LvcCzURC2Z2KH7sk8=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "+AY97HJSywuDA34XJKpLfgbsO7LvcCzURC2Z2KH7sk8=",
        "kty": "RSA",
        "n": "sMZBQJkUVV4RTi5swTv_JMak8n-4JjianF_5f29FAig91GnxPUAMwIVrxmki7XEdz62iAtG1JDS7zQdH2z_AmPZRGtuE-gloQgPFgfmSJuDzCCC-kS9q_snk5F_3llI5aMdg4GfPIVe2G9wnZK9QSMjiYtmnZGFQgGVYDHOQ29cV4hNEhHXbXUEMkLQQjJcEQDU6oL7wwHiumEf-XsAsH2PfQuB50UbIfci0_OB0u2kivYHwN6TzfYJsyCJSZzSYXnzSP3DfaBgk5lss2x6qdc_XtwNVf92v6lxCOh1p_BQyfIA_SsJwkfucuq6uFgQ99MCsGsnjf6LpIsxDhzY6BQ",
        "use": "sig",
    },
    "fwYykvPi+cGGFlD4w9ROtxz3l1El8ZlzxgKE9H1Emmw=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "fwYykvPi+cGGFlD4w9ROtxz3l1El8ZlzxgKE9H1Emmw=",
        "kty": "RSA",
        "n": "1KvoEuISeQR0LTahdAKuKeRw8AYEUQYq3biVzKPnX9gF5jAJDC1VyxVeOr3gzjExerYM1mtr4Y8UZdiU-xxzyz1oOG5ox46SjOfFf2n7V7A1dsY2Gtwflo0yvoL19oJ4j0Xsz6jeGULoBoCdFj5yJYFJTwv662ZdoVMu0unU88WS0K8KXdPqZI5KcQBKbcXSnhSgXG764TCV-xR5XPOh_eHdNkR-azwSHbTV59MuNZh3kRmxfDDA5L5RZmS7qsDtjFWdQIsi-6yv_1YBl3jmXuV7i2B0U6uW3gVfsRW_JAYdYjPru3xMyoRUB96gS_4aeX_FpfsRSUGsuDRIOGaYdw",
        "use": "sig",
    },
    # Beta Keys
    "WFfW27ixAxovU0sr94McxBv6dVfZlKOP8n6pRofpbGU=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "WFfW27ixAxovU0sr94McxBv6dVfZlKOP8n6pRofpbGU=",
        "kty": "RSA",
        "n": "vp04zUZDRHOcdjsvI5Fl7PUqtmZwvieAdmTa_14iKEP8cZ6yexvdKOU4NO0FANxbejaqSH5BhjrkPVnQQxK0rcFhlypw1JdAs2ZTYobiRht6mT318Ddlo_g7x9FLuz5voE1l7QufXeZUjPbDKMtMzPFTuEZPOOZi-9BUDTMfDLEBwwUVM1fkxyl7K8qNZNAJXt4yN9WpMzlzCAVTP-F2Rx94Aw0llHphFUN8TnJeNphN_LJGpiRGppV7knXnwo-noWgY_kRls6rOVn5oA_vYRhHSMlxmfgh9_BuhCI4AmP929jiPfBdJClBQoDMoTBTXxZMHwUdY3Ov6HS50Yd5K8w",
        "use": "sig",
    },
    "+5wtSk7CNYO9mMgz37g3+tdHXII/DDKMkcNA0Gk1EjU=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "+5wtSk7CNYO9mMgz37g3+tdHXII/DDKMkcNA0Gk1EjU=",
        "kty": "RSA",
        "n": "pjWb-XkbU8Tqv8u32THH_jiPimHauvNUK0KIahCGe5WipWXAisKKCqx-wKjohxNEXbVodY7h2R-cEjCCzGyofcw_Zw0f50yzXuJc3rRxzIMDnB5FGd3Y9YIYiq-8wtYErJmbxPbakpYVnrLQ4tbIfK5hQDyp2k0LH6yxkwaOPmYTHH4TGv2QcNcg-0SkgyfEOL3fJhMtUtiXC2eGqO28h6ndqluixY19PwT-4eDcdNIMW1oAus7bZA2HSfeJBOXb0VBpOvTKfdIpKPUv5FUr7zi6aAMlGjLE6s_EhlhZFSAhZdscj72rFNpUemZ2lQQrkP2uB9nh381Komomrms0rw",
        "use": "sig",
    },
}


def get_known_key(key_id: str, region: str, pool_id: str):
    try:
        return KNOWN_KEYS[key_id]
    except KeyError:
        try:
            matching_key = _fetch_known_keys(region, pool_id)[key_id]
        except KeyError:
            raise UnknownKeyError(key_id)
    logger.warning(
        "The keys used for the authorizer had to be loaded from the Cognito user pool (region: "
        "%s, pool_id: %s). These should be cached in the authorizer itself to reduce latency.",
        region,
        pool_id,
    )
    return matching_key


@functools.cache
def _fetch_known_keys(region: str, pool_id: str):
    import requests

    key_url = (
        f"https://cognito-idp.{region}.amazonaws.com/{pool_id}/.well-known/jwks.json"
    )

    try:
        with requests.get(key_url, timeout=5) as response:
            if response.status_code >= 400:
                logger.error(
                    "Failed to fetch keys from %s, status code %s, response %s",
                    key_url,
                    response.status_code,
                    response.text,
                )
                raise KeyFetchError
            try:
                data = response.json()
            except requests.JSONDecodeError:
                logger.error(
                    "Could not decode JSON from key fetch response from %s, status code %s, response %s",
                    key_url,
                    response.status_code,
                    response.text,
                )
                raise KeyFetchError
    except requests.Timeout:
        logger.error("Request to Cognito well-known keys timed out")
        raise KeyFetchError

    return {key_data["kid"]: key_data for key_data in data["keys"]}


class UnknownKeyError(RuntimeError):
    def __init__(self, requested_key_id: str, *args: Any, **kwargs: Any):
        super().__init__("", *args, **kwargs)
        self.requested_key_id = requested_key_id


class KeyFetchError(RuntimeError):
    pass
