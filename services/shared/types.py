# ruff: noqa: N815

from collections.abc import Callable
from functools import wraps
from typing import Any, Literal, NotRequired, TypedDict


class SimpleDateRange(TypedDict):
    start: str
    end: NotRequired[str]


class _HttpSegment(TypedDict):
    method: str
    path: str
    protocol: str
    sourceIp: str
    userAgent: str


class _RequestContext(TypedDict):
    accoundId: str
    apiId: str
    authentication: Any
    authorizer: Any
    domainName: str
    domainPrefix: str
    http: _HttpSegment
    requestId: str
    routeKey: str
    stage: str
    time: str
    timeEpoch: int


class LambdaApiGatewayEvent(TypedDict):
    version: str
    routeKey: str
    rawPath: str
    rawQueryString: str
    cookies: list[str]
    headers: dict[str, str]
    queryStringParameters: dict[str, str]
    requestContext: _RequestContext
    body: str | None
    pathParameters: dict[str, str]
    isBase64Encoded: bool
    stageVariables: dict[str, str]


LambdaEventBridgeEvent = TypedDict(
    "LambdaEventBridgeEvent",
    {
        "version": str,
        "id": str,
        "detail-type": str,
        "source": str,
        "account": str,
        "time": str,
        "region": str,
        "resources": list[str],
        "detail": dict[str, Any],
    },
)


class _SqsAttributes(TypedDict):
    ApproximateReceiveCount: str
    SentTimestamp: str
    SenderId: str
    ApproximateFirstReceiveTimestamp: str


class SqsMessageAttribute(TypedDict):
    stringValue: NotRequired[str]
    binaryValue: NotRequired[bytes]
    stringListValues: NotRequired[list[str]]
    binaryListValues: NotRequired[list[bytes]]
    dataType: str


SqsMessageAttributes = dict[str, SqsMessageAttribute]


class SqsMessage(TypedDict):
    messageId: str
    receiptHandle: str
    body: str
    attributes: _SqsAttributes
    messageAttributes: SqsMessageAttributes
    md5OfBody: str
    eventSource: Literal["aws:sqs"]
    eventSourceARN: str
    awsRegion: str


class LambdaSqsEvent(TypedDict):
    Records: list[SqsMessage]


class LambdaContext:
    def get_remaining_time_in_millis(self) -> int:
        ...

    @property
    def function_name(self) -> str:
        ...

    @property
    def function_version(self) -> str:
        ...

    @property
    def invoked_function_arn(self) -> str:
        ...

    @property
    def memory_limit_in_mb(self) -> int:
        ...

    @property
    def aws_request_id(self) -> str:
        ...

    @property
    def log_group_name(self) -> str:
        ...

    @property
    def log_stream_name(self) -> str:
        ...


def verify_running_in_eventbridge(
    handler_to_wrap: Callable[[LambdaEventBridgeEvent, LambdaContext], None]
):
    @wraps(handler_to_wrap)
    def wrapper(event: LambdaEventBridgeEvent, context: LambdaContext):
        if not _is_scheduled_event(event):
            error_message = "EventsLoader called outside of an EventBridge context"
            raise RuntimeError(error_message)
        return handler_to_wrap(event, context)

    return wrapper


def _is_scheduled_event(event: LambdaEventBridgeEvent):
    return event.get("detail-type") == "Scheduled Event"


class SocialAccountTokenRotationRecord(TypedDict):
    id: str  # aka entity_id
    sk: str  # Should be in format f"tokens_{service}_{username}
    token_expiry_date: str
    service: str
    username: str
    directive: str


TOKEN_ROTATION_DIRECTIVE = "token_rotation"  # noqa: S105


ApplicationStageName = Literal["dev", "beta", "prod", "localstack"]
EffectiveApplicationStageName = Literal["dev", "beta", "prod"]
