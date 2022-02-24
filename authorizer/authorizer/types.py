from typing import TypedDict


class _HttpSegment(TypedDict):
    method: str
    path: str
    protocol: str
    sourceIp: str
    userAgent: str


class _RequestContext(TypedDict):
    accoundId: str
    apiId: str
    authentication: object
    authorizer: object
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
