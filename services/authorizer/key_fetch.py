import requests


# TODO: A faster alternative would be to store the known keys in a dict, and use the fetch
# as a fallback.
def fetch_known_keys(region: str, pool_id: str):
    key_url = (
        f"https://cognito-idp.{region}.amazonaws.com/{pool_id}/.well-known/jwks.json"
    )

    with requests.get(key_url) as response:
        data = response.json()

    return {key_data["kid"]: key_data for key_data in data["keys"]}
