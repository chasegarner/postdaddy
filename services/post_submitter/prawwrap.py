import contextlib
import logging
from typing import Mapping

from asyncpraw import exceptions as praw_exceptions
from asyncprawcore import exceptions as prawcore_exceptions
import requests

from shared.metrics import Timer, use_async_metrics

logger = logging.getLogger(__name__)


@contextlib.asynccontextmanager
async def run_praw_async_reddit_request(
    operation_name: str, *, properties: Mapping[str, str] | None = None
):

    async with use_async_metrics() as metrics:
        metrics.put_dimensions(
            {
                "ExternalService": "Reddit",
                "Operation": f"praw.{operation_name}",
            }
        )
        try:
            with Timer() as timer:
                yield
        except praw_exceptions.RedditAPIException as err:
            metrics.put_metric("praw.RedditAPIException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered praw.RedditAPIException, Operation: {operation_name}"
            )
            raise
        except praw_exceptions.ClientException as err:
            metrics.put_metric("praw.ClientException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered praw.ClientException, Operation: {operation_name}"
            )
            raise
        except praw_exceptions.AsyncPRAWException as err:
            metrics.put_metric("praw.AsyncPRAWException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered other praw.AsyncPRAWException, Operation: {operation_name}"
            )
            raise
        except prawcore_exceptions.RequestException as err:
            metrics.put_metric("prawcore.RequestException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered prawcore.RequestException, Operation: {operation_name}"
            )
            raise
        except prawcore_exceptions.ResponseException as err:
            metrics.put_metric("prawcore.ResponseException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered prawcore.ResponseException, Operation: {operation_name}"
            )
            response: requests.Response = err.response
            metrics.set_property("StatusCode", response.status_code)
            logger.error(
                "Status code: %s, response body: %s",
                response.status_code,
                response.text,
            )
            raise
        except prawcore_exceptions.AsyncPrawcoreException:
            metrics.put_metric("prawcore.AsyncPrawcoreException", 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered other prawcore.AsyncPrawcoreException, Operation: {operation_name}"
            )
            raise
        except Exception as err:
            exception_name = err.__class__.__name__
            metrics.put_metric(exception_name, 1)
            metrics.put_metric("Failure", 1)
            logger.exception(
                f"Encountered {exception_name}, Operation: {operation_name}"
            )
            raise
        else:
            metrics.put_metric("Success", 1)
            metrics.put_metric(
                "Runtime", timer.elapsed_time_in_milliseconds, "Milliseconds"
            )
        finally:
            if properties:
                for key, value in properties.items():
                    metrics.set_property(key, value)
            metrics.put_metric("OperationCount", 1)
