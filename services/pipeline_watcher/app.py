import logging
from typing import Final, cast

from shared.aws.lambda_types import LambdaContext, LambdaEventBridgeEvent
from shared.metrics import MetricConstants, use_metrics

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)


def handler(event: LambdaEventBridgeEvent, _context: LambdaContext) -> None:
    logger.error("Received new pipeline event: %s", event)

    detail = event.get("detail", {})
    pipeline_name = cast(str | None, detail.get("pipeline"))
    pipeline_state = detail.get("state")

    if pipeline_name and pipeline_state == "FAILED":
        put_failed_pipeline_executions_metric(pipeline_name)


def put_failed_pipeline_executions_metric(pipeline_name: str) -> None:
    with use_metrics() as metrics:
        metrics.set_namespace(MetricConstants.APPLICATION_NAME)
        metrics.set_dimensions({MetricConstants.PIPELINE_NAME: pipeline_name})
        metrics.put_metric(MetricConstants.FAILURE, 1)
