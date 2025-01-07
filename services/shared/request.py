from http import HTTPStatus
import logging
from typing import Any, Final

import httpx

from shared.metrics import MetricConstants, MetricsGenerator, Timer

logger: Final = logging.getLogger(__name__)


def run_api_operation_with_metrics(
    *,
    http_client: httpx.Client,
    metrics_generator: MetricsGenerator,
    request: httpx.Request,
    dependency_name: str,
    api_method_name: str,
    standardized_endpoint_name: str,
):
    with metrics_generator() as metrics:
        metrics.put_dimensions(
            {
                MetricConstants.METHOD_NAME: api_method_name,
                MetricConstants.EXTERNAL_DEPENDENCY: dependency_name,
                MetricConstants.ENDPOINT: standardized_endpoint_name,
                MetricConstants.HTTP_METHOD: request.method,
            }
        )
        try:
            with Timer() as timer:
                response = http_client.send(request)
        except httpx.TimeoutException as e:
            metrics.put_metric(MetricConstants.TIMEOUT, 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Request timeout to %s: %s %s",
                dependency_name,
                request.method,
                request.url,
            )
            raise RequestTimeoutError from e
        except httpx.HTTPError as e:
            metrics.put_metric("HttpError", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "HTTP-related error encountered during a call to %s: %s %s",
                dependency_name,
                request.method,
                request.url,
            )
            raise RequestTransportError from e
        except httpx.InvalidURL as e:
            metrics.put_metric("InvalidUrl", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Invalid URL for a call to %s: %s %s",
                dependency_name,
                request.method,
                request.url,
            )
            raise RequestApplicationError from e
        except Exception as e:
            metrics.put_metric("OtherRequestError", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Unhandled exception when making a request to %s: %s %s",
                dependency_name,
                request.method,
                request.url,
            )
            raise RequestApplicationError from e
        else:
            metrics.put_metric(MetricConstants.STATUS_CODE, response.status_code)
            metrics.put_metric(MetricConstants.RESPONSE_SIZE, len(response.content))
            metrics.put_metric(
                MetricConstants.DURATION,
                timer.elapsed_time_in_milliseconds,
                MetricConstants.MILLISECONDS,
            )
            if (
                response.status_code >= HTTPStatus.OK
                and response.status_code < HTTPStatus.MULTIPLE_CHOICES
            ):
                metrics.put_metric(MetricConstants.SUCCESS, 1)
                metrics.put_metric(MetricConstants.TWO_XX_RESPONSE, 1)
            elif (
                response.status_code >= HTTPStatus.MULTIPLE_CHOICES
                and response.status_code < HTTPStatus.BAD_REQUEST
            ):
                metrics.put_metric(MetricConstants.FAILURE, 1)
                metrics.put_metric(MetricConstants.THREE_XX_RESPONSE, 1)
            elif (
                response.status_code >= HTTPStatus.BAD_REQUEST
                and response.status_code < HTTPStatus.INTERNAL_SERVER_ERROR
            ):
                metrics.put_metric(MetricConstants.FAILURE, 1)
                metrics.put_metric(MetricConstants.FOUR_XX_ERROR, 1)
            elif response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
                metrics.put_metric(MetricConstants.TRANSIENT_FAILURE, 1)
                metrics.put_metric(MetricConstants.FIVE_XX_ERROR, 1)
        finally:
            metrics.put_metric(MetricConstants.REQUEST_COUNT, 1)

        if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
            logger.error(
                "Encountered a %s error in a %s API call: %s %s; response: %s",
                response.status_code,
                dependency_name,
                request.method,
                request.url,
                response.text,
            )
            raise ServerResponseError(response)
        elif response.status_code == HTTPStatus.NOT_FOUND:
            logger.error(
                "Encountered a %s error in a %s API call: %s %s; response: %s",
                response.status_code,
                dependency_name,
                request.method,
                request.url,
                response.text,
            )
            raise NotFoundResponseError(response)
        elif response.status_code >= HTTPStatus.MULTIPLE_CHOICES:
            logger.error(
                "Encountered a %s error in a %s API call: %s %s; response: %s",
                response.status_code,
                dependency_name,
                request.method,
                request.url,
                response.text,
            )
            raise ClientResponseError(response)

        return response


class RequestError(Exception):
    pass


class RequestTimeoutError(RequestError):
    pass


class RequestTransportError(RequestError):
    pass


class RequestApplicationError(RequestError):
    pass


class ResponseError(Exception):
    def __init__(self, response: httpx.Response, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.response = response


class ServerResponseError(ResponseError):
    pass


class ClientResponseError(ResponseError):
    pass


class NotFoundResponseError(ClientResponseError):
    pass
