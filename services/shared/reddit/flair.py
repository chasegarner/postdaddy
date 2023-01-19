import logging
from typing import Literal, Optional, TypedDict, Union, cast

from shared.reddit import make_reddit_api_url
from shared.reddit.authorization import RedditConnectionsAccessor


logger = logging.getLogger(__name__)


class RichTextFlairItemText(TypedDict):
    e: Literal["text"]
    t: str


class RichTextFlairItemEmoji(TypedDict):
    e: Literal["emoji"]
    a: str
    u: str


RichTextFlairItem = Union[RichTextFlairItemText, RichTextFlairItemEmoji]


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


LinkFlairV2Item = Union[LinkTextFlairV2Item, LinkRichTextFlairV2Item]
LinkFlairV2ResponseData = Union[list[LinkFlairV2Item], FlairErrorItem]


class BaseUserVisibleFlair(TypedDict):
    id: str
    bg: str
    c: Literal["l", "d"]
    m: bool


class UserVisibleTextOnlyFlair(BaseUserVisibleFlair):
    t: Literal["t"]
    v: str


class UserVisibleRichTextFlair(BaseUserVisibleFlair):
    t: Literal["rt"]
    v: list[str]
    f: str


UserVisibleLinkFlair = Union[UserVisibleTextOnlyFlair, UserVisibleRichTextFlair]


class FlairGetter:
    def __init__(self, accessor: RedditConnectionsAccessor):
        self._accessor = accessor

    def get_flair_for_subreddit(
        self, principal_id: str, subreddit: str, account_name: Optional[str] = None
    ) -> Optional[list[UserVisibleLinkFlair]]:
        if account_name:
            session = self._accessor.get_authorized_session(principal_id, account_name)
        else:
            session = self._accessor.get_non_specific_authorized_session(principal_id)
            if not session:
                return None

        with session.get(
            make_reddit_api_url(f"r/{subreddit}/api/link_flair_v2")
        ) as response:
            if response.status_code != 200:
                return []
            data = response.json()

        data = cast(LinkFlairV2ResponseData, data)

        if "kind" in data:
            return []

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
    return flair["type"] == "text" or all([("t" in x) for x in flair["richtext"]])


def _get_component(part: RichTextFlairItem):
    if part["e"] == "text":
        return part["t"]
    return part["u"]
