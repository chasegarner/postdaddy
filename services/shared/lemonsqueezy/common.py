from typing import Literal, NotRequired, ReadOnly, TypedDict


class LemonsqueezyApiHeaders(
    TypedDict(
        "_LemonsqueezyHyphenatedApiHeaders",
        {
            "content-type": ReadOnly[Literal["application/vnd.api+json"]],
        },
    )
):
    accept: ReadOnly[Literal["application/vnd.api+json"]]
    authorization: ReadOnly[str]


class _LemonsqueezyApiErrorJsonApi(TypedDict):
    version: ReadOnly[Literal["1.0"]]


class _LemonsqueezyApiErrorSource(TypedDict):
    parameter: ReadOnly[NotRequired[str]]
    pointer: ReadOnly[NotRequired[str]]


class _LemonsqueezyApiErrorDetails(TypedDict):
    detail: ReadOnly[str]
    status: ReadOnly[str]
    title: ReadOnly[str]
    code: ReadOnly[NotRequired[str]]
    source: ReadOnly[NotRequired[_LemonsqueezyApiErrorSource]]


class LemonsqueezyApiError(TypedDict):
    jsonapi: ReadOnly[_LemonsqueezyApiErrorJsonApi]
    errors: ReadOnly[list[_LemonsqueezyApiErrorDetails]]


class _LemonsqueezyRelationshipLinks(TypedDict):
    related: ReadOnly[str]
    self: ReadOnly[str]


class LemonsqueezyRelationshipLinksItem(TypedDict):
    links: ReadOnly[_LemonsqueezyRelationshipLinks]


class LemonsqueezySelfLinks(TypedDict):
    self: ReadOnly[str]
