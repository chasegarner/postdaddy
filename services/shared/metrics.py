import asyncio
from contextlib import contextmanager
from time import perf_counter
from typing import Any

from aws_embedded_metrics.logger.metrics_logger_factory import create_metrics_logger  # type: ignore


@contextmanager
def use_metrics():
    try:
        logger = create_metrics_logger()
        yield logger
    except Exception as e:
        raise e
    finally:
        loop = asyncio.get_event_loop()
        loop.run_until_complete(logger.flush())


class timeit:
    def __enter__(self):
        self.time = perf_counter()
        return self

    def __exit__(self, type: Any, value: Any, traceback: Any):
        self.time = perf_counter() - self.time
