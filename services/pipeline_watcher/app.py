from typing import cast

from shared.metrics import use_metrics
from shared.types import LambdaContext, LambdaEventBridgeEvent


def handler(event: LambdaEventBridgeEvent, _context: LambdaContext) -> None:
    detail = event.get("detail", {})
    pipeline_name = cast(str | None, detail.get("pipeline"))
    pipeline_state = detail.get("state")

    if pipeline_name and pipeline_state == "FAILED":
        put_failed_pipeline_executions_metric(pipeline_name)


def put_failed_pipeline_executions_metric(pipeline_name: str) -> None:
    with use_metrics() as metrics:
        metrics.set_namespace("Custom/CodePipeline")
        metrics.set_dimensions({"Name": "PipelineName", "Value": pipeline_name})
        metrics.put_metric("FailedPipelineExecutions", 1, "Count")
