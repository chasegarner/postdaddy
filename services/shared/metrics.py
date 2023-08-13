import asyncio
from contextlib import asynccontextmanager, contextmanager
from time import perf_counter_ns
from types import TracebackType

from aws_embedded_metrics.logger.metrics_logger_factory import create_metrics_logger


@contextmanager
def use_metrics():
    try:
        logger = create_metrics_logger()
        yield logger
    finally:
        loop = asyncio.get_event_loop()
        loop.run_until_complete(logger.flush())


@asynccontextmanager
async def use_async_metrics():
    try:
        logger = create_metrics_logger()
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
        ) * 1_000_000
