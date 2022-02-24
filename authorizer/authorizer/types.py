from dataclasses import dataclass
from typing import Any, NamedTuple, TypedDict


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


Credentials = NamedTuple("Credentials", [("username", str), ("password", str)])


@dataclass
class Tokens:
    auth: str
    refresh: str
    id: str

    def is_auth_expired(self):
        pass

    @classmethod
    def empty(cls):
        return cls("", "", "")
