import base64
import json
import logging
from time import perf_counter_ns
from typing import Any, TypedDict

import httpx

from shared.metrics import use_metrics
from shared.reddit import MAIN_APP_USER_AGENT

_REDDIT_ACCESS_TOKEN_ENDPOINT = "https://www.reddit.com/api/v1/access_token"

logger = logging.getLogger(__name__)


class RedditAccessTokenPayload(TypedDict):
    access_token: str
    refresh_token: str | None
    token_type: str
    expires_in: int
    scope: str


class RedditIdentityResponse(TypedDict):
    snoovatar_img: str
    created_utc: float
    comment_karma: int
    link_karma: int
    is_suspended: bool
    verified: bool
    name: str


class RedditSecret(TypedDict):
    client_id: str
    client_secret: str


class RedditClient:
    def __init__(self, reddit_secret: RedditSecret):
        self._reddit_secret = reddit_secret
        self._client = httpx.Client(timeout=5)
        self._default_headers = {
            "User-Agent": MAIN_APP_USER_AGENT,
        }

    def get_initial_tokens(
        self, access_code: str, redirect_url: str
    ) -> RedditAccessTokenPayload | None:
        data = {
            "grant_type": "authorization_code",
            "code": access_code,
            "redirect_uri": redirect_url,
        }
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "POST",
                    _REDDIT_ACCESS_TOKEN_ENDPOINT,
                    data=data,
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
            return None

        if response.status_code >= 400:
            logger.error(
                "Received a %s code from the %s endpoint, response %s",
                response.status_code,
                _REDDIT_ACCESS_TOKEN_ENDPOINT,
                response.text,
            )
            return None
        try:
            return response.json()
        except json.JSONDecodeError:
            logger.error(
                "Response from the %s endpoint is not valid JSON, code %s, response %s",
                _REDDIT_ACCESS_TOKEN_ENDPOINT,
                response.status_code,
                response.text,
            )
            return None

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

        if response.status_code >= 400:
            logger.error(
                "Failed to revoke a refresh token, response is %s", response.text
            )

    def get_reddit_account_info(self, auth_token: str) -> RedditIdentityResponse | None:
        try:
            response = self._run_reddit_request(
                httpx.Request(
                    "GET",
                    "https://oauth.reddit.com/api/v1/me",
                    headers={
                        **self._default_headers,
                        "Authorization": f"bearer {auth_token}",
                    },
                ),
                "/api/v1/me",
            )
        except httpx.TimeoutException:
            return None
        if response.status_code >= 400:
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

    # def get_subreddit_info(self, access_token: str, subreddit_name: str):
    #     response = self._run_reddit_request(
    #         httpx.Request(
    #             "GET",
    #             f"https://oauth.reddit.com/r/{subreddit_name}/about",
    #             headers={
    #                 **self._default_headers,
    #                 "Authorization": f"bearer {access_token}",
    #             }
    #         ),
    #         "/r/<subreddit>/about"
    #     )

    def _run_reddit_request(self, request: httpx.Request, endpoint_for_metric: str):
        with use_metrics() as metrics:
            metrics.put_dimensions(
                {
                    "ExternalService": "Reddit",
                    "Endpoint": endpoint_for_metric,
                    "HttpMethod": request.method,
                }
            )
            try:
                with Timer() as t:
                    response = self._client.send(request)
            except httpx.TimeoutException as err:
                metrics.put_metric("Timeout", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"Timeout error occurred: {err}, Endpoint: {request.url}"
                )
                raise
            except httpx.TransportError as err:
                metrics.put_metric("TransportError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"Connection error occurred: {err}, Endpoint: {request.url}"
                )
                raise
            except httpx.HTTPError as err:
                metrics.put_metric("HttpError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(f"HTTP error occurred: {err}, Endpoint: {request.url}")
                raise
            except Exception as err:
                metrics.put_metric("OtherError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"Other error occurred: {err}, Endpoint: {request.url}"
                )
                raise
            else:
                metrics.put_metric("Success", 1)
                metrics.put_metric("StatusCode", response.status_code)
                metrics.put_metric("ResponseSize", len(response.content))
                if response.status_code >= 200 and response.status_code < 300:
                    metrics.put_metric("2xxResponse", 1)
                elif response.status_code >= 300 and response.status_code < 400:
                    metrics.put_metric("3xxResponse", 1)
                elif response.status_code >= 400 and response.status_code < 500:
                    metrics.put_metric("4xxError", 1)
                elif response.status_code >= 500:
                    metrics.put_metric("5xxError", 1)
                metrics.put_metric("Latency", t.elapsed_time * 1_000, "Microseconds")
            finally:
                metrics.put_metric("RequestCount", 1)

        return response


def _get_encoded_http_auth_credentials(reddit_secret: RedditSecret):
    client_id = reddit_secret["client_id"]
    client_secret = reddit_secret["client_secret"]
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")
    return f"Basic {credentials}"


class Timer:
    """
    Context manager for timing an operation.
    """

    def __enter__(self):
        self._start_time = perf_counter_ns()
        self.elapsed_time = 0
        return self

    def __exit__(self, _type: Any, _value: Any, _traceback: Any):
        self.end_time = perf_counter_ns()
        self.elapsed_time = self.end_time - self._start_time
