_author = "FredrickBear"
_version = "0.1.0"

MAIN_APP_USER_AGENT = f"web:postdaddy:v{_version} (by /u/{_author})"
INDEXER_APP_USER_AGENT = f"web:postdaddy-insights:v{_version} (by /u/{_author})"

_REDDIT_API_URL_BASE = "https://oauth.reddit.com"


def make_reddit_api_url(path: str):
    if path.startswith("/"):
        path = path[1:]
    return f"{_REDDIT_API_URL_BASE}/{path}"
