from collections.abc import Mapping
import contextlib
from dataclasses import dataclass
import logging
from typing import Any, Literal

from aws_embedded_metrics.logger.metrics_logger import MetricsLogger
from aws_embedded_metrics.storage_resolution import StorageResolution

from shared.metrics import MetricConstants, use_async_metrics

logger = logging.getLogger(__name__)


OperationStatus = Literal["success", "failure", "transient_failure"]


@dataclass(frozen=True)
class MetricsOperation:
    _metrics: MetricsLogger
    operation_name: str
    method_name: str
    metric_properties: Mapping[str, str]

    def put_metric(
        self,
        key: str,
        value: float,
        unit: str = "None",
        storage_resolution: StorageResolution = StorageResolution.STANDARD,
    ):
        return self._metrics.put_metric(key, value, unit, storage_resolution)

    def set_property(self, key: str, value: Any):
        return self._metrics.set_property(key, value)


@contextlib.asynccontextmanager
async def get_reddit_operation_metrics(
    *,
    operation_name: str,
    method_name: str,
    properties: Mapping[str, str] | None = None,
):
    async with use_async_metrics() as metrics:
        metrics.put_dimensions(
            {
                MetricConstants.EXTERNAL_DEPENDENCY: MetricConstants.DEPENDENCY_REDDIT,
                MetricConstants.METHOD_NAME: f"asyncpraw.{method_name}",
                MetricConstants.OPERATION: operation_name,
            }
        )
        if properties:
            for key, value in properties.items():
                metrics.set_property(key, value)
        try:
            yield MetricsOperation(
                _metrics=metrics,
                operation_name=operation_name,
                method_name=method_name,
                metric_properties=properties or {},
            )
        finally:
            metrics.put_metric(MetricConstants.COUNT, 1)
