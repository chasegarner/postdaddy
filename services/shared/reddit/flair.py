from http import HTTPStatus
import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict, cast

import httpx

from shared.reddit.client import RedditClient

logger: Final = logging.getLogger(__name__)


class RichTextFlairItemText(TypedDict):
    e: ReadOnly[Literal["text"]]
    t: ReadOnly[str]


class RichTextFlairItemEmoji(TypedDict):
    e: ReadOnly[Literal["emoji"]]
    a: ReadOnly[str]
    u: ReadOnly[str]


RichTextFlairItem = RichTextFlairItemText | RichTextFlairItemEmoji


class LinkFlairV2ItemBase(TypedDict):
    text_editable: ReadOnly[bool]
    allowable_content: ReadOnly[str]
    text: ReadOnly[str]
    max_emojis: ReadOnly[int]
    text_color: ReadOnly[Literal["dark", "light"]]
    mod_only: ReadOnly[bool]
    css_class: ReadOnly[str]
    background_color: ReadOnly[str]
    id: ReadOnly[str]


class LinkTextFlairV2Item(LinkFlairV2ItemBase):
    type: ReadOnly[Literal["text"]]
    richtext: ReadOnly[list[RichTextFlairItem]]


class LinkRichTextFlairV2Item(LinkFlairV2ItemBase):
    type: ReadOnly[Literal["richtext"]]
    richtext: ReadOnly[list[RichTextFlairItem]]


class _FlairErrorItemData(TypedDict):
    after: ReadOnly[Literal[None]]
    dist: ReadOnly[Literal[0]]
    modhash: ReadOnly[Literal[None]]
    geo_filter: ReadOnly[Literal[""]]
    children: ReadOnly[list[str]]
    before: ReadOnly[Literal[None]]


class FlairErrorItem(TypedDict):
    kind: ReadOnly[Literal["Listing"]]
    data: ReadOnly[_FlairErrorItemData]


LinkFlairV2Item = LinkTextFlairV2Item | LinkRichTextFlairV2Item
LinkFlairV2ResponseData = list[LinkFlairV2Item] | FlairErrorItem


class BaseUserVisibleFlair(TypedDict):
    id: ReadOnly[str]
    bg: ReadOnly[str]
    c: ReadOnly[Literal["l", "d"]]
    m: ReadOnly[bool]


class _UserVisibleTextOnlyFlair(BaseUserVisibleFlair):
    t: ReadOnly[Literal["t"]]
    v: ReadOnly[str]


class _UserVisibleRichTextFlair(BaseUserVisibleFlair):
    t: ReadOnly[Literal["rt"]]
    v: ReadOnly[list[str]]
    f: ReadOnly[str]


UserVisibleLinkFlair = _UserVisibleTextOnlyFlair | _UserVisibleRichTextFlair


def get_flair_for_subreddit(
    reddit_client: RedditClient, access_token: str, subreddit: str
) -> list[UserVisibleLinkFlair]:
    if subreddit.lower().startswith("u_"):
        return []

    try:
        response = reddit_client.get_subreddit_flair(access_token, subreddit)
    except httpx.TimeoutException:
        raise FlairTimeoutError

    if response.status_code != HTTPStatus.OK:
        if response.status_code == HTTPStatus.FORBIDDEN:
            # No flair in subreddit
            return []
        elif response.status_code == HTTPStatus.NOT_FOUND:
            raise SubredditDoesNotExistError(subreddit)
        logger.error(
            "Failed to get flair from subreddit %s; error code is %s, error is %s",
            subreddit,
            response.status_code,
            response.text,
        )
        raise FlairRedditError(subreddit)
    data = response.json()

    data = cast(LinkFlairV2ResponseData, data)

    if "kind" in data:
        logger.error(
            "Failed to get flair from subreddit %s; Subreddit probably doesn't exist",
            subreddit,
        )
        raise SubredditDoesNotExistError(subreddit)

    return _render_flair(data)


def _render_flair(flairs: list[LinkFlairV2Item]) -> list[UserVisibleLinkFlair]:
    processed_flair: list[UserVisibleLinkFlair] = []
    for flair in flairs:
        if _is_flair_text_only(flair):
            processed_flair.append(
                {
                    "id": flair["id"],
                    "bg": flair["background_color"],
                    "c": "l" if flair["text_color"] == "light" else "d",
                    "t": "t",
                    "v": flair["text"],
                    "m": flair["mod_only"],
                }
            )
        else:
            processed_flair.append(
                {
                    "id": flair["id"],
                    "bg": flair["background_color"],
                    "c": "l" if flair["text_color"] == "light" else "d",
                    "t": "rt",
                    "v": [_get_component(part) for part in flair["richtext"]],
                    "m": flair["mod_only"],
                    "f": flair["text"],
                }
            )
    return processed_flair


def _is_flair_text_only(flair: LinkFlairV2Item):
    return flair["type"] == "text" or all(("t" in x) for x in flair["richtext"])


def _get_component(part: RichTextFlairItem):
    if part["e"] == "text":
        return part["t"]
    return part["u"]


class FlairRetrievalError(Exception):
    pass


class FlairRedditError(FlairRetrievalError):
    def __init__(self, subreddit_name: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = f"Could not load flair for Subreddit r/{subreddit_name}, Reddit is probably down"
        self.subreddit_name = subreddit_name


class SubredditDoesNotExistError(FlairRetrievalError):
    def __init__(self, subreddit_name: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = f"Could not load flair for Subreddit r/{subreddit_name}, "
        self.subreddit_name = subreddit_name


class FlairTimeoutError(FlairRetrievalError):
    pass
