import base64
import contextlib
from http import HTTPStatus
import json
import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict, cast

import httpx

from shared.metrics import MetricConstants, Timer, use_metrics
from shared.reddit import MAIN_APP_USER_AGENT

_REDDIT_API_URL_BASE: Final = "https://oauth.reddit.com"
_REDDIT_ACCESS_TOKEN_ENDPOINT: Final = (
    "https://www.reddit.com/api/v1/access_token"  # noqa: S105
)

logger: Final = logging.getLogger(__name__)


class RedditAccessTokenPayload(TypedDict):
    access_token: ReadOnly[str]
    refresh_token: ReadOnly[str | None]
    token_type: ReadOnly[str]
    expires_in: ReadOnly[int]
    scope: ReadOnly[str]


class RedditIdentityResponse(TypedDict):
    snoovatar_img: ReadOnly[str]
    created_utc: ReadOnly[float]
    comment_karma: ReadOnly[int]
    link_karma: ReadOnly[int]
    is_suspended: ReadOnly[bool]
    verified: ReadOnly[bool]
    name: ReadOnly[str]


class RedditSecret(TypedDict):
    client_id: ReadOnly[str]
    client_secret: ReadOnly[str]


class _AllowedPostTypes(TypedDict):
    images: ReadOnly[bool]
    text: ReadOnly[bool]
    videos: ReadOnly[bool]
    links: ReadOnly[bool]
    spoilers: ReadOnly[bool]


class RedditAutocompleteV1Entry(TypedDict):
    numSubscribers: ReadOnly[int]
    name: ReadOnly[str]
    allowedPostTypes: ReadOnly[_AllowedPostTypes]
    id: ReadOnly[str]
    primaryColor: ReadOnly[str]
    communityIcon: ReadOnly[str]
    icon: ReadOnly[str]


class RedditAutocompleteV1Response(TypedDict):
    subreddits: ReadOnly[list[RedditAutocompleteV1Entry]]


class RedditPostRequirementsV1Response(TypedDict):
    body_blacklisted_strings: ReadOnly[list[str]]
    body_regexes: ReadOnly[list[str]]
    body_required_strings: ReadOnly[list[str]]
    body_restriction_policy: ReadOnly[Literal["none", "notAllowed", "required"]]
    body_text_max_length: ReadOnly[int | None]
    body_text_min_length: ReadOnly[int | None]
    domain_blacklist: ReadOnly[list[str]]
    domain_whitelist: ReadOnly[list[str]]
    gallery_captions_requirement: ReadOnly[Literal["none"]]
    gallery_max_items: ReadOnly[int | None]
    gallery_min_items: ReadOnly[int | None]
    gallery_urls_requirement: ReadOnly[Literal["none"]]
    guidelines_display_policy: ReadOnly[None]
    guidelines_text: ReadOnly[str | None]
    is_flair_required: ReadOnly[bool]
    link_repost_age: ReadOnly[int | None]
    link_restriction_policy: ReadOnly[Literal["none", "blacklist", "whitelist"]]
    title_blacklisted_strings: ReadOnly[list[str]]
    title_regexes: ReadOnly[list[str]]
    title_required_strings: ReadOnly[list[str]]
    title_text_max_length: ReadOnly[int | None]
    title_text_min_length: ReadOnly[int | None]


class RedditClient:
    def __init__(self, reddit_secret: RedditSecret):
        self._reddit_secret = reddit_secret
        self._client = httpx.Client(timeout=5)
        self._default_headers = {
            "User-Agent": MAIN_APP_USER_AGENT,
        }

    def get_initial_tokens(self, access_code: str, redirect_url: str):
        return self._get_tokens(
            {
                "grant_type": "authorization_code",
                "code": access_code,
                "redirect_uri": redirect_url,
            }
        )

    def get_new_tokens(self, refresh_token: str):
        return self._get_tokens(
            {"grant_type": "refresh_token", "refresh_token": refresh_token}
        )

    def _get_tokens(self, request_data: dict[str, str]) -> RedditAccessTokenPayload:
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "POST",
                    _REDDIT_ACCESS_TOKEN_ENDPOINT,
                    data=request_data,
                    headers={
                        **self._default_headers,
                        "Authorization": _get_encoded_http_auth_credentials(
                            self._reddit_secret
                        ),
                    },
                ),
                "/api/v1/access_token",
            )
        except httpx.TransportError:
            logger.error(
                "Could not retrieve a new access token (endpoint %s)",
                _REDDIT_ACCESS_TOKEN_ENDPOINT,
            )
            error_message = "Failed to connect to Reddit"
            raise RedditServiceUnavaliableError(error_message)

        if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
            logger.error(
                "Could not retrieve a new access token, Reddit is probably down; code: %s, response: %s",
                response.status_code,
                response.text,
            )
            error_message = (
                "Reddit account authentication failed. Reddit is probably down."
            )
            raise RedditServiceUnavaliableError(error_message)

        if response.status_code >= HTTPStatus.BAD_REQUEST:
            logger.error(
                "Could not retrieve a new access token, client error; code %s, response %s",
                response.status_code,
                response.text,
            )
            error_message = "Error authenticating with Reddit"
            raise RedditPermissionsError(error_message)

        try:
            response_data = response.json()
        except json.JSONDecodeError:
            logger.error(
                "Could not deserialize a Reddit access token response, response: %s",
                response.text,
            )
            error_message = "Error authenticating with Reddit"
            raise RedditPermissionsError(error_message)

        if "error" in response_data:
            logger.error(
                "Error in Reddit access token response data, response JSON: %s",
                response_data,
            )
            error_message = "Error authenticating with Reddit"
            raise RedditPermissionsError(error_message)

        return response_data

    def revoke_refresh_token(self, token: str):
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "POST",
                    "https://www.reddit.com/api/v1/revoke_token",
                    data={"token": token},
                    headers={
                        **self._default_headers,
                        "Authorization": _get_encoded_http_auth_credentials(
                            self._reddit_secret
                        ),
                    },
                ),
                "/api/v1/revoke_token",
            )
        except httpx.TransportError:
            return

        if response.status_code >= HTTPStatus.BAD_REQUEST:
            logger.error(
                "Failed to revoke a refresh token, response is %s", response.text
            )

    def get_reddit_account_info(
        self, access_token: str
    ) -> RedditIdentityResponse | None:
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "GET",
                    "https://oauth.reddit.com/api/v1/me",
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {access_token}",
                    },
                ),
                "/api/v1/me",
            )
        except httpx.TimeoutException:
            return None
        if response.status_code >= HTTPStatus.BAD_REQUEST:
            logger.error(
                "Received a %s code from the /v1/me endpoint, response %s",
                response.status_code,
                response.text,
            )
            return None
        try:
            return response.json()
        except json.JSONDecodeError:
            logger.error(
                "Response from the /v1/me endpoint is not valid JSON, code %s, response %s",
                response.status_code,
                response.text,
            )
            return None

    def autocomplete_subreddit_names(
        self, access_token: str, query: str, *, nsfw: bool
    ) -> RedditAutocompleteV1Response:
        params = {
            "include_over_18": nsfw,
            "include_profiles": False,
            "query": query[:24] if len(query) > 25 else query,
        }
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "GET",
                    _make_reddit_api_url("api/subreddit_autocomplete"),
                    params=params,
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {access_token}",
                    },
                ),
                "/api/subreddit_autocomplete",
            )
        except httpx.TransportError:
            error_message = "Could not reach Reddit"
            raise RedditServiceUnavaliableError(error_message)

        if response.status_code >= HTTPStatus.BAD_REQUEST:
            logger.error("Autocomplete request failed")
            error_message = "Request was non-200"
            raise RedditPermissionsError(error_message)

        return response.json()

    def get_subreddit_info(self, access_token: str, subreddit: str):
        # TODO: If a subreddit isn't found, it will return a redirect (302) to a search, which PostDaddy does not handle
        # correctly. Using "does subreddit exist" guards in the handler prevents this behavior from being encountered.
        # But this is a blaring hole in my implementation.
        try:
            return self._run_reddit_request(
                httpx.Request(
                    "GET",
                    f"https://oauth.reddit.com/r/{subreddit}/about",
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {access_token}",
                    },
                ),
                "/r/<subreddit>/about",
            )
        except httpx.TransportError:
            logging.error("Timed out getting the about info for r/{%s}", subreddit)
            return None

    def get_subreddit_flair(self, access_token: str, subreddit: str):
        return self._run_reddit_request(
            httpx.Request(
                "GET",
                _make_reddit_api_url(f"r/{subreddit}/api/link_flair_v2"),
                headers={
                    **self._default_headers,
                    "Authorization": f"bearer {access_token}",
                },
            ),
            "r/<subreddit>/api/link_flair_v2",
        )

    def get_subreddit_listings(
        self,
        access_token: str,
        subreddit: str,
        category: str,
        timeframe: str,
        limit: int,
        after: str | None,
    ):
        if after:
            after_param = f"&after=t3_{after}"
        else:
            after_param = ""

        url = f"https://oauth.reddit.com/r/{subreddit}/{category}?t={timeframe}&limit={limit}{after_param}"

        with self._use_long_timeout():
            return self._run_reddit_request(
                httpx.Request(
                    "GET",
                    url,
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {access_token}",
                    },
                ),
                "/r/<subreddit>/<category>",
            )

    def get_post_requirements(self, access_token: str, subreddit_name: str):
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "GET",
                    f"https://oauth.reddit.com/api/v1/{subreddit_name}/post_requirements",
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {access_token}",
                    },
                ),
                "/api/v1/<subreddit>/post_requirements",
            )
        except httpx.TimeoutException:
            logger.error(
                "Timed out while getting post requirements for r/%s", subreddit_name
            )
            return None

        if response.status_code != HTTPStatus.OK:
            logger.error(
                "Failed to get post requirements from subreddit %s; error code is %s, error is %s",
                subreddit_name,
                response.status_code,
                response.text,
            )
            return None
        return cast(RedditPostRequirementsV1Response, response.json())

    def _run_reddit_request(self, request: httpx.Request, endpoint_for_metric: str):
        with use_metrics() as metrics:
            metrics.put_dimensions(
                {
                    MetricConstants.EXTERNAL_DEPENDENCY: MetricConstants.DEPENDENCY_REDDIT,
                    MetricConstants.ENDPOINT: endpoint_for_metric,
                    MetricConstants.HTTP_METHOD: request.method,
                }
            )
            try:
                with Timer() as timer:
                    response = self._client.send(request)
            except httpx.TimeoutException:
                metrics.put_metric(MetricConstants.TIMEOUT, 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception("Timeout error occurred, endpoint: %s", request.url)
                raise
            except httpx.TransportError:
                metrics.put_metric("TransportError", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception("Connection error occurred, endpoint: %s", request.url)
                raise
            except httpx.HTTPError:
                metrics.put_metric("HttpError", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception("HTTP error occurred, endpoint: %s", request.url)
                raise
            except Exception:
                metrics.put_metric("OtherError", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception("Other error occurred, endpoint: %s", request.url)
                raise
            else:
                metrics.put_metric(MetricConstants.SUCCESS, 1)
                metrics.put_metric(MetricConstants.STATUS_CODE, response.status_code)
                metrics.put_metric(MetricConstants.RESPONSE_SIZE, len(response.content))
                if (
                    response.status_code >= HTTPStatus.OK
                    and response.status_code < HTTPStatus.MULTIPLE_CHOICES
                ):
                    metrics.put_metric(MetricConstants.TWO_XX_RESPONSE, 1)
                elif (
                    response.status_code >= HTTPStatus.MULTIPLE_CHOICES
                    and response.status_code < HTTPStatus.BAD_REQUEST
                ):
                    metrics.put_metric(MetricConstants.THREE_XX_RESPONSE, 1)
                elif (
                    response.status_code >= HTTPStatus.BAD_REQUEST
                    and response.status_code < HTTPStatus.INTERNAL_SERVER_ERROR
                ):
                    metrics.put_metric(MetricConstants.FOUR_XX_ERROR, 1)
                elif response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
                    metrics.put_metric(MetricConstants.FIVE_XX_ERROR, 1)
                metrics.put_metric(
                    MetricConstants.DURATION,
                    timer.elapsed_time_in_milliseconds,
                    MetricConstants.MILLISECONDS,
                )
            finally:
                metrics.put_metric(MetricConstants.REQUEST_COUNT, 1)

        return response

    @contextlib.contextmanager
    def _use_long_timeout(self):
        original_timeout = self._client.timeout
        try:
            self._client.timeout = 20
            yield
        finally:
            self._client.timeout = original_timeout


def _get_encoded_http_auth_credentials(reddit_secret: RedditSecret):
    client_id = reddit_secret["client_id"]
    client_secret = reddit_secret["client_secret"]
    credentials = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode(
        "ascii"
    )
    return f"Basic {credentials}"


class RedditPermissionsError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class RedditServiceUnavaliableError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


def _make_reddit_api_url(path: str):
    if path.startswith("/"):
        path = path[1:]
    return f"{_REDDIT_API_URL_BASE}/{path}"
