# ruff: noqa: N815

from collections.abc import Callable
from functools import wraps
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict


class SimpleDateRange(TypedDict):
    start: ReadOnly[str]
    end: ReadOnly[NotRequired[str]]


class _HttpSegment(TypedDict):
    method: ReadOnly[str]
    path: ReadOnly[str]
    protocol: ReadOnly[str]
    sourceIp: ReadOnly[str]
    userAgent: ReadOnly[str]


class _RequestContext(TypedDict):
    accoundId: ReadOnly[str]
    apiId: ReadOnly[str]
    authentication: ReadOnly[Any]
    authorizer: ReadOnly[Any]
    domainName: ReadOnly[str]
    domainPrefix: ReadOnly[str]
    http: ReadOnly[_HttpSegment]
    requestId: ReadOnly[str]
    routeKey: ReadOnly[str]
    stage: ReadOnly[str]
    time: ReadOnly[str]
    timeEpoch: ReadOnly[int]


class LambdaApiGatewayEvent(TypedDict):
    version: ReadOnly[str]
    routeKey: ReadOnly[str]
    rawPath: ReadOnly[str]
    rawQueryString: ReadOnly[str]
    cookies: ReadOnly[list[str]]
    headers: ReadOnly[dict[str, str]]
    queryStringParameters: ReadOnly[dict[str, str]]
    requestContext: ReadOnly[_RequestContext]
    body: ReadOnly[str | None]
    pathParameters: ReadOnly[dict[str, str]]
    isBase64Encoded: ReadOnly[bool]
    stageVariables: ReadOnly[dict[str, str]]


LambdaEventBridgeEvent = TypedDict(
    "LambdaEventBridgeEvent",
    {
        "version": ReadOnly[str],
        "id": ReadOnly[str],
        "detail-type": ReadOnly[str],
        "source": ReadOnly[str],
        "account": ReadOnly[str],
        "time": ReadOnly[str],
        "region": ReadOnly[str],
        "resources": ReadOnly[list[str]],
        "detail": ReadOnly[dict[str, Any]],
    },
)


class _SqsAttributes(TypedDict):
    ApproximateReceiveCount: ReadOnly[str]
    SentTimestamp: ReadOnly[str]
    SenderId: ReadOnly[str]
    ApproximateFirstReceiveTimestamp: ReadOnly[str]


class SqsMessageAttribute(TypedDict):
    stringValue: ReadOnly[NotRequired[str]]
    binaryValue: ReadOnly[NotRequired[bytes]]
    stringListValues: ReadOnly[NotRequired[list[str]]]
    binaryListValues: ReadOnly[NotRequired[list[bytes]]]
    dataType: ReadOnly[str]


SqsMessageAttributes = dict[str, SqsMessageAttribute]


class SqsMessage(TypedDict):
    messageId: ReadOnly[str]
    receiptHandle: ReadOnly[str]
    body: ReadOnly[str]
    attributes: ReadOnly[_SqsAttributes]
    messageAttributes: ReadOnly[SqsMessageAttributes]
    md5OfBody: ReadOnly[str]
    eventSource: ReadOnly[Literal["aws:sqs"]]
    eventSourceARN: ReadOnly[str]
    awsRegion: ReadOnly[str]


class LambdaSqsEvent(TypedDict):
    Records: ReadOnly[list[SqsMessage]]


class LambdaContext:
    def get_remaining_time_in_millis(self) -> int: ...

    @property
    def function_name(self) -> str: ...

    @property
    def function_version(self) -> str: ...

    @property
    def invoked_function_arn(self) -> str: ...

    @property
    def memory_limit_in_mb(self) -> int: ...

    @property
    def aws_request_id(self) -> str: ...

    @property
    def log_group_name(self) -> str: ...

    @property
    def log_stream_name(self) -> str: ...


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
    id: ReadOnly[str]  # aka entity_id
    sk: ReadOnly[str]  # Should be in format f"tokens_{service}_{username}
    token_expiry_date: ReadOnly[str]
    service: ReadOnly[str]
    username: ReadOnly[str]
    directive: ReadOnly[str]


TOKEN_ROTATION_DIRECTIVE: Final = "token_rotation"  # noqa: S105


ApplicationStageName = Literal["dev", "beta", "prod", "localstack"]
EffectiveApplicationStageName = Literal["dev", "beta", "prod"]


class SocialAccountConnectionUri(TypedDict):
    redirect_uri: str


class PendingScheduledPostCount(TypedDict):
    scheduled: int


class SocialAccountDeletionConfirmation(TypedDict):
    deleted: str
