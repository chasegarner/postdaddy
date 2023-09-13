from collections.abc import Mapping
import contextlib
import logging

import aiohttp
from asyncpraw import exceptions as praw_exceptions
from asyncprawcore import exceptions as prawcore_exceptions

from shared.metrics import MetricConstants, Timer, use_async_metrics

logger = logging.getLogger(__name__)


@contextlib.asynccontextmanager
async def run_praw_async_reddit_request(
    operation_name: str, *, properties: Mapping[str, str] | None = None
):

    async with use_async_metrics() as metrics:
        metrics.put_dimensions(
            {
                MetricConstants.EXTERNAL_DEPENDENCY: "Reddit",
                MetricConstants.OPERATION: f"praw.{operation_name}",
            }
        )
        try:
            with Timer() as timer:
                yield
        except praw_exceptions.RedditAPIException:
            metrics.put_metric("praw.RedditAPIException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered praw.RedditAPIException, Operation: %s", operation_name
            )
            raise
        except praw_exceptions.ClientException:
            metrics.put_metric("praw.ClientException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered praw.ClientException, Operation: %s", operation_name
            )
            raise
        except praw_exceptions.AsyncPRAWException:
            metrics.put_metric("praw.AsyncPRAWException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered other praw.AsyncPRAWException, Operation: %s",
                operation_name,
            )
            raise
        except prawcore_exceptions.RequestException:
            metrics.put_metric("prawcore.RequestException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered prawcore.RequestException, Operation: %s", operation_name
            )
            raise
        except prawcore_exceptions.ResponseException as err:
            metrics.put_metric("prawcore.ResponseException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered prawcore.ResponseException, Operation: %s", operation_name
            )
            response: aiohttp.ClientResponse = err.response
            metrics.set_property(MetricConstants.STATUS_CODE, response.status)
            logger.error(
                "Status code: %s, response body: %s",
                response.status,
                response.text,
            )
            raise
        except prawcore_exceptions.AsyncPrawcoreException:
            metrics.put_metric("prawcore.AsyncPrawcoreException", 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered other prawcore.AsyncPrawcoreException, Operation: %s",
                operation_name,
            )
            raise
        except Exception as err:
            exception_name = err.__class__.__name__
            metrics.put_metric(exception_name, 1)
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Encountered %s, Operation: %s", exception_name, operation_name
            )
            raise
        else:
            metrics.put_metric(MetricConstants.SUCCESS, 1)
            metrics.put_metric(
                MetricConstants.DURATION,
                timer.elapsed_time_in_milliseconds,
                MetricConstants.MILLISECONDS,
            )
        finally:
            if properties:
                for key, value in properties.items():
                    metrics.set_property(key, value)
            metrics.put_metric(MetricConstants.COUNT, 1)
