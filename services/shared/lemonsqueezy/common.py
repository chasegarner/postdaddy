from typing import Literal, NotRequired, TypedDict


class LemonsqueezyApiHeaders(
    TypedDict(
        "_LemonsqueezyHyphenatedApiHeaders",
        {
            "content-type": Literal["application/vnd.api+json"],
        },
    )
):
    accept: Literal["application/vnd.api+json"]
    authorization: str


class _LemonsqueezyApiErrorJsonApi(TypedDict):
    version: Literal["1.0"]


class _LemonsqueezyApiErrorSource(TypedDict):
    parameter: NotRequired[str]
    pointer: NotRequired[str]


class _LemonsqueezyApiErrorDetails(TypedDict):
    detail: str
    status: str
    title: str
    code: NotRequired[str]
    source: NotRequired[_LemonsqueezyApiErrorSource]


class LemonsqueezyApiError(TypedDict):
    jsonapi: _LemonsqueezyApiErrorJsonApi
    errors: list[_LemonsqueezyApiErrorDetails]


class _LemonsqueezyRelationshipLinks(TypedDict):
    related: str
    self: str


class LemonsqueezyRelationshipLinksItem(TypedDict):
    links: _LemonsqueezyRelationshipLinks


class LemonsqueezySelfLinks(TypedDict):
    self: str
