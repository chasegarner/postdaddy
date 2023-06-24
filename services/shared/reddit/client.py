import logging
from time import perf_counter_ns
from typing import Any

import httpx

from shared.metrics import use_metrics
from shared.reddit import MAIN_APP_USER_AGENT

logger = logging.getLogger(__name__)


class RedditClient:
    def __init__(self):
        self._client = httpx.Client(
            headers={"Content-Type": MAIN_APP_USER_AGENT}, timeout=5
        )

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
                    f"Timeout error occurred: {err}, Endpoint: {endpoint_for_metric}"
                )
                raise
            except httpx.TransportError as err:
                metrics.put_metric("TransportError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"Connection error occurred: {err}, Endpoint: {endpoint_for_metric}"
                )
                raise
            except httpx.HTTPError as err:
                metrics.put_metric("HttpError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"HTTP error occurred: {err}, Endpoint: {endpoint_for_metric}"
                )
                raise
            except Exception as err:
                metrics.put_metric("OtherError", 1)
                metrics.put_metric("Failure", 1)
                logger.exception(
                    f"Other error occurred: {err}, Endpoint: {endpoint_for_metric}"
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
                metrics.put_metric("Latency", t.elapsed_time, "Nanoseconds")
            finally:
                metrics.put_metric("RequestCount", 1)

        return response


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
