from typing import Any, Literal, Optional, TypedDict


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
    body: str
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


class _SqsMessage(TypedDict):
    messageId: str
    receiptHandle: str
    body: str
    attributes: _SqsAttributes
    messageAttributes: dict[str, str]
    md5OfBody: str
    eventSource: Literal["aws:sqs"]
    eventSourceARN: str
    awsRegion: str


class LambdaSqsEvent(TypedDict):
    Records: list[_SqsMessage]


class DynamoKey(TypedDict):
    name: str
    value: str


# TODO: This should be nestable/composable, but for now keep it simple
class DynamoFilter(TypedDict):
    property_name: str
    values: list[str]
    condition: str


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


class _CreatePostRequestPayload(TypedDict):
    account: str
    title: str
    content: Optional[str]
    link: Optional[str]
    subreddit: str
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool


CreatePostRequest = TypedDict(
    "CreatePostRequest",
    {"as": Optional[str], "scheduled_date": str, "content": _CreatePostRequestPayload},
)
