import asyncio
from collections.abc import Callable
from contextlib import AbstractContextManager, asynccontextmanager, contextmanager
from dataclasses import dataclass
from time import perf_counter_ns
from types import TracebackType

from aws_embedded_metrics.logger.metrics_logger import MetricsLogger
from aws_embedded_metrics.logger.metrics_logger_factory import create_metrics_logger

MetricsGenerator = Callable[[], AbstractContextManager[MetricsLogger]]


@contextmanager
def use_metrics():
    try:
        logger = create_metrics_logger()
    except Exception as e:
        error_message = "Failed to initialize the metrics logger"
        raise RuntimeError(error_message) from e
    try:
        yield logger
    finally:
        loop = asyncio.get_event_loop()
        loop.run_until_complete(logger.flush())


@asynccontextmanager
async def use_async_metrics():
    try:
        logger = create_metrics_logger()
    except Exception as e:
        error_message = "Failed to initialize the async metrics logger"
        raise RuntimeError(error_message) from e
    try:
        yield logger
    finally:
        await logger.flush()


class Timer:
    """
    Context manager for timing an operation.
    """

    def __enter__(self):
        self._start_time = perf_counter_ns()
        self.elapsed_time_in_milliseconds = 0
        return self

    def __exit__(
        self,
        _type: type[BaseException] | None,
        _value: BaseException | None,
        _traceback: TracebackType | None,
    ):
        self.end_time = perf_counter_ns()
        self.elapsed_time_in_milliseconds = (
            self.end_time - self._start_time
        ) / 1_000_000


@dataclass(frozen=True)
class MetricConstants:
    SUCCESS: str = "Success"
    TRANSIENT_FAILURE: str = "TransientFailure"
    FAILURE: str = "Failure"
    COUNT: str = "Count"
    OPERATION: str = "Operation"
    METHOD_NAME: str = "MethodName"
    EVENT: str = "Event"
    DURATION: str = "Duration"
    TIMEOUT: str = "Timeout"

    MILLISECONDS: str = "Milliseconds"

    EXTERNAL_DEPENDENCY: str = "ExternalDependency"
    DEPENDENCY_REDDIT: str = "Reddit"
    DEPENDENCY_TIKTOK: str = "TikTok"
    DEPENDENCY_LEMONSQUEEZY: str = "LemonSqueezy"
    DEPENDENCY_ACTIVECAMPAIGN: str = "ActiveCampaign"

    ENDPOINT: str = "Endpoint"
    HTTP_METHOD: str = "HttpMethod"
    STATUS_CODE: str = "StatusCode"
    RESPONSE_SIZE: str = "ResponseSize"
    REQUEST_COUNT: str = "RequestCount"
    TWO_XX_RESPONSE: str = "2xxResponse"
    THREE_XX_RESPONSE: str = "3xxResponse"
    FOUR_XX_ERROR: str = "4xxError"
    FIVE_XX_ERROR: str = "5xxError"

    PRINCIPAL_ID: str = "PrincipalId"
    ENTITY_ID: str = "EntityId"
    EMAIL_ADDRESS: str = "EmailAddress"
    POST_ID: str = "PostId"
    REDDIT_CONTENT_ID: str = "RedditContentId"
    SERVICE_ACCOUNT_NAME: str = "ServiceAccountName"

    PIPELINE_NAME: str = "PipelineName"
    APPLICATION_NAME: str = "PostDaddy"
