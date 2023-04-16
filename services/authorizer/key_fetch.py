import functools
import logging
from typing import Any

logger = logging.getLogger(__name__)


KNOWN_KEYS = {
    # Dev Keys
    "m2KtOknpamXyCfydQ4g2n6Xa2FF035YDk3CyUhnJ2TU=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "m2KtOknpamXyCfydQ4g2n6Xa2FF035YDk3CyUhnJ2TU=",
        "kty": "RSA",
        "n": "z-Yer7nKzLSHt0KSxAKQrEs_MDd0l0msTlYdp5nPUdaxw2FG283CTFxfLcD3Jck-5bzNVHo7ZZ1bWc0XwsWNiJ9jxIBwKHpnSwetXy9y_mW3s5E-d8BqCjrCtR4eCwDzMRkCRJzrD_ayLuZC3qcRAvJNM_9THloSDF9xvPsG-lkUIbKZKwKh1DQUs1pxXUjKiAX1NHICUJXj7iyeMb3E_cER5ue7XB4vu56pD-xrm2OgzlWp0-3kAeoFRv4RIIhsv4v3PdmJrixDc-IJlKBgbk4diAEp4ktS-OsYZ-VN1llYbPIMT_jVfD_26yGcXWyRMmJ4w9q_GKtvVsFP3mYfCw",
        "use": "sig",
    },
    "u2oLUuxwkIuobNNIJ+5h9brXxQwKbKO4GRTk2ucEfic=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "u2oLUuxwkIuobNNIJ+5h9brXxQwKbKO4GRTk2ucEfic=",
        "kty": "RSA",
        "n": "nrkWbhthq6vddVPLA78rF8U5vULnjY0CbS8bmUI5ISGw-R_MNRyDwuZU6mt-mPBf7DVwte_wcRQcWMvNPaP7s-Y5Pu-tbfjvdADlGeRSO0Uxyk7b4O9U4YX979YEAZ3YM0VVgJwfcOWMhMAqdX2OhQ-AgsMV2dB0J4V2CSbyeep_EyVxGkiAqdciqRGaHZOMZ5roVxrtuJkWsHici6_msJZ7pUQEtpGYQ8QBPHWleYYjMAuZvUNCRhpvRblDZ-9kkpokxnhiI6WgchxKHGqiOD0VJEIufCcepm3O3BQgqKKXHaKW2v-4nu2GGiyqE6B1DSEGZXyuoPjECf_vP-pwhw",
        "use": "sig",
    },
    # Beta Keys
    "s3ox4qaPJlZ0mSXKbtfkBTGx+qe7U20jfgh0d1BN+T8=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "s3ox4qaPJlZ0mSXKbtfkBTGx+qe7U20jfgh0d1BN+T8=",
        "kty": "RSA",
        "n": "n5I4Fl3di_BGMSG5Vds0wDHx0IPPZVTvABlKhyxUl03Ut0T7BhqNNnUxxi03Y1oJUcCYKEbWMaYr4AdW6WuyF-HHapC5Xtjbix0BuZWTpv8D_-wDBOlo2XYzvWsfjX-d_GzTBHGXr4aowLhxbAEfavC7N0a9QVRgc_2h-vF_WkapEnpEqSF9oImXNM8EUS6Hy3RsZt1BVAVXCsskGHkyhpVNDdUsIs2ZKrcMUzHPONmWGgf2lKegI7jxhhO_zRl2AIvS2xj_j0H39DJIAjFPvJWb39pt1SWzv-l18cuHCttHcjsb1PlOYxXmt1xEFTNJ30KN2GEc5_yis14xTtF-Aw",
        "use": "sig",
    },
    "c0O1TogIzw3Nysj3VD2TIMGn4OIlJ97dcws62pJxBtk=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "c0O1TogIzw3Nysj3VD2TIMGn4OIlJ97dcws62pJxBtk=",
        "kty": "RSA",
        "n": "zn34faYjXMT_hyb6zZrkIallsIw3NziucSECsFvcstIKYwB5F3jM75QavXOVZYRoe-EN9QCyR37sIAyUXMIOyRjQX2Dk094Dfc6-3HMxUDVai79WneMn7vULk75-2mnowVmV9f_b7SL9sIV_Uc9rLUVc-U_xak9l_tq_sovKk4Vi1TL1yGPU3Be1-X50TVVgSdiO5_sJfJWWTQT_zVV3ytaYKP7Gi5cv35S7KdcPQo6x_0jc5DmOUPSRT4Ha2sJGsms9tCnP_RHHDPlY3gKlyLv5XKZIqzIsHc8GxRJjeE89rKEXpf50P1gir_Y9ZTVaHRhOYqrv6yg-I796YmRplw",
        "use": "sig",
    },
    # Prod Keys
    "uZ44uhUQoQemUdTyvrAO7wAwJbjWKzLCFOCM1iNO4w0=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "uZ44uhUQoQemUdTyvrAO7wAwJbjWKzLCFOCM1iNO4w0=",
        "kty": "RSA",
        "n": "qFJvItzvfZmIiZCY3yxF_GdhwvOKrd6Fj2Os-xPEiGkogyoQklp3U6ZrW8jPbfKDSas7qYwpvusxn90f1Kyi85QkcWs8e8N6asM72vFc3LLoK_TAgXUF5zu3pyzeMddkuIY1GJVtb4dvDXyFhDxOjy1rTve2ZTGKSdfpI5v2NXKzcN224FH2-iCDzOHU26Qje9MhVqc435aRGV-lQI4zn9IW5pRoBFsULaxHwyt09ScIiVhgaHCwU0eB_E7Bs-9Or2IYw6WtztwyOP2MyVAVSxGkhMp2KDrzsuhd5GJDgXp8I_Nlu7Z6L_Ws9NW8luCuGCtjysnQCvxOC60hPAZ3YQ",
        "use": "sig",
    },
    "seilUFNZnEqtwvNTMDJ4Xj+yUjzkMlt5CBZfCdz+EB0=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "seilUFNZnEqtwvNTMDJ4Xj+yUjzkMlt5CBZfCdz+EB0=",
        "kty": "RSA",
        "n": "2zHknrspMlDMXkJTgnOXoWubyxqbKRs2BmQekkToGap0z0b-6Q23zvF1ZGyyqfD-XWP9_6a-ZBuhpxPrpteeUDtzmeBeyKu8mNjny5qj_1koZ3yiPYvdeBKBUgbbnkU41soShc3Le_dVfLoK7mx6u1zdNRvocFSwO_wi4zi9IlYmHmjlwZbQj_ylMU4p7KhNYKYI3brcVKhdyQNpvdpel6idx2hq6FyJNd8ovoF4fHGERHaBciKNsLHcQE-6e7N8c3L4I_N8EWPx_ByFMVBBSkDhetZCGf7zdjn7K-e1f0DzZXlin6zT74C2oLEEFDLGlOVVz8MoHuxmKgPvCAMMtw",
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
