import functools
import logging
from typing import Any


logger = logging.getLogger(__name__)


KNOWN_KEYS = {
    "9/A6Qg9cr9RqiqsJNfF150PWFBqEYC1BkezZ4zUFK5g=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "9/A6Qg9cr9RqiqsJNfF150PWFBqEYC1BkezZ4zUFK5g=",
        "kty": "RSA",
        "n": "tvdfM7pl4pT1xfxBZF6aqF4odeV9Vkr8-FbIg0BpWkUzqln-duXt0Tg6WDa_btnsjHVVdv5cD1TnTSZEeUAAry6697852Yqi3JiXTPWG5-Uv2nQr0RIYWMtEf6UbauR8fFyLTpKSEHs-mxunkcN8yP6am5n6qJt3PRPZo8eizYu7hocI1tVXy1mEIbAulYFeoUpgXfckTTPIm28x1mR4DuSyZ6M2V9t3SrFwmXnHrtPAp2yzTOpYfvYhcZL3mByPY2pXQnuHdBu4HX-3yoipgEegR8adJ7j4mcwd8ee3bQ6cUele9yAMmf9sTRVL3ZT9cfbvJjzzct-SSTHr2sYPcQ",
        "use": "sig",
    },
    "F2PvZf1BjG4eu8RueI2e1/ypbYtK0AVMtkdh23XVjdw=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "F2PvZf1BjG4eu8RueI2e1/ypbYtK0AVMtkdh23XVjdw=",
        "kty": "RSA",
        "n": "vlSIYfct95FDD3THPnh559uyCLNmbf8eGh8jnXVEmeJKehr2CUExw1pyn73oemx-aFeg_Olkrf-863uWuS6XVyZ8tOAZgrsb2g7ZDoWXU3QOZ3wvdkQz6tT5KjJoMm6PnV665qmFsQzh607oACCxBtkabnOBTkTKxp4vWdbt3HPZNMKRHDTv6snP26Uu7BH9mKADGZzhV_qP92Ut85sKWYjl6OE2xYB8t9iU6jespx6-lLc4JFAM8qG3RvZiCzF53zAuuVxRsbzU0cMk5oEOFEqiToftX0al1AD_Nx_4ByQGjDzlsqZ8DtZWYlax28iV1xC8DRiX5Ph3K4PNt77TLQ",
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
    logger.warn(
        "The keys used for the authorizer had to be loaded from the Cognito user pool (region: "
        f"{region}, pool_id: {pool_id}). These should be cached in the authorizer itself to reduce latency."
    )
    return matching_key


@functools.cache
def _fetch_known_keys(region: str, pool_id: str):
    import requests

    key_url = (
        f"https://cognito-idp.{region}.amazonaws.com/{pool_id}/.well-known/jwks.json"
    )

    with requests.get(key_url) as response:
        data = response.json()

    return {key_data["kid"]: key_data for key_data in data["keys"]}


class UnknownKeyError(RuntimeError):
    def __init__(self, requested_key_id: str, *args: Any, **kwargs: Any):
        super().__init__("", *args, **kwargs)
        self.requested_key_id = requested_key_id
