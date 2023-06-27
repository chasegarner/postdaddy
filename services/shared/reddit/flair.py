from http import HTTPStatus
import logging
from typing import Any, Literal, TypedDict, cast

import httpx

from shared.reddit import MAIN_APP_USER_AGENT, make_reddit_api_url, reddit_request

logger = logging.getLogger(__name__)


class RichTextFlairItemText(TypedDict):
    e: Literal["text"]
    t: str


class RichTextFlairItemEmoji(TypedDict):
    e: Literal["emoji"]
    a: str
    u: str


RichTextFlairItem = RichTextFlairItemText | RichTextFlairItemEmoji


class LinkFlairV2ItemBase(TypedDict):
    text_editable: bool
    allowable_content: str
    text: str
    max_emojis: int
    text_color: Literal["dark", "light"]
    mod_only: bool
    css_class: str
    background_color: str
    id: str


class LinkTextFlairV2Item(LinkFlairV2ItemBase):
    type: Literal["text"]
    richtext: list[RichTextFlairItem]


class LinkRichTextFlairV2Item(LinkFlairV2ItemBase):
    type: Literal["richtext"]
    richtext: list[RichTextFlairItem]


class _FlairErrorItemData(TypedDict):
    after: Literal[None]
    dist: Literal[0]
    modhash: Literal[None]
    geo_filter: Literal[""]
    children: list[str]
    before: Literal[None]


class FlairErrorItem(TypedDict):
    kind: Literal["Listing"]
    data: _FlairErrorItemData


LinkFlairV2Item = LinkTextFlairV2Item | LinkRichTextFlairV2Item
LinkFlairV2ResponseData = list[LinkFlairV2Item] | FlairErrorItem


class BaseUserVisibleFlair(TypedDict):
    id: str
    bg: str
    c: Literal["l", "d"]
    m: bool


class _UserVisibleTextOnlyFlair(BaseUserVisibleFlair):
    t: Literal["t"]
    v: str


class _UserVisibleRichTextFlair(BaseUserVisibleFlair):
    t: Literal["rt"]
    v: list[str]
    f: str


UserVisibleLinkFlair = _UserVisibleTextOnlyFlair | _UserVisibleRichTextFlair


@reddit_request("/api/link_flair_v2")
def get_flair_for_subreddit(
    access_token: str, subreddit: str
) -> list[UserVisibleLinkFlair]:
    if subreddit.lower().startswith("u_"):
        return []

    try:
        response = httpx.get(
            make_reddit_api_url(f"r/{subreddit}/api/link_flair_v2"),
            headers={
                "User-Agent": MAIN_APP_USER_AGENT,
                "Authorization": f"bearer {access_token}",
            },
        )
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
