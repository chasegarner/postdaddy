from typing import Literal, TypedDict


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
