import abc
from enum import Enum
from typing import Literal, Optional, TypedDict
import uuid

import shortuuid  # type: ignore

from dataclasses import dataclass


class LifecycleStatus(str, Enum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    ATTENTION = "attention"


class PostStatus(str, Enum):
    SCHEDULED = "scheduled"
    RESCHEDULED = "rescheduled"
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELED = "canceled"


class _DynamoPostContent(TypedDict):
    spoilers: bool
    original_content: bool
    nsfw: bool
    link: Optional[str]
    flair: Optional[str]
    title: str
    content: Optional[str]
    subreddit: str
    send_replies_to_inbox: bool


class DynamoStandalonePost(TypedDict):
    app_team_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    scheduled_date: str
    fire_date: str
    date_updated: str
    created_by: str
    status: str
    lifecycle: str
    contents: _DynamoPostContent
    team_id: str
    last_updated_by: str
    date_created: str
    posted_date: Optional[str]
    app_id: str
    account: str
    id: str
    type: str
    service: Literal["reddit"]
    url: Optional[str]
    failure_reason: Optional[str]


@dataclass
class BaseMetadata(metaclass=abc.ABCMeta):
    id: str
    app_id: str
    team_id: str
    context_id: Optional[str]
    date_created: str
    created_by: str
    date_updated: str
    last_updated_by: str

    @property
    def app_team_id(self):
        return f"{self.app_id}_{self.team_id}"

    @abc.abstractproperty
    def sort_key(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def composite_key(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def calendar_key(self) -> str:
        raise NotImplementedError


@dataclass
class PostableItemMixin:
    account: str
    scheduled_date: str
    posted_date: Optional[str]
    url: Optional[str]
    lifecycle_status: LifecycleStatus
    status: str
    service: Literal["reddit"]
    failure_reason: Optional[str]


@dataclass
class StandalonePostContent:
    title: str
    content: Optional[str]
    link: Optional[str]
    subreddit: str
    flair: Optional[str]
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool


@dataclass
class StandalonePost(PostableItemMixin, BaseMetadata):

    TYPE = "standalone"
    SECONDARY_TYPE = "post"

    contents: StandalonePostContent

    @property
    def sort_key(self):
        return f"{self.TYPE}_{self.id}"

    @property
    def composite_key(self):
        context_id = self.context_id if self.context_id else "PERSONAL"
        return f"{self.SECONDARY_TYPE}_{self.lifecycle_status}_{context_id}_{self.scheduled_date}_{self.id}"

    @property
    def calendar_key(self):
        context_id = self.context_id if self.context_id else "PERSONAL"
        return f"{self.SECONDARY_TYPE}_{context_id}_{self.scheduled_date}_{self.id}"

    def as_dict(self) -> DynamoStandalonePost:
        return {
            "app_team_id": self.app_team_id,
            "sort_key": self.sort_key,
            "composite_key": self.composite_key,
            "calendar_key": self.calendar_key,
            "scheduled_date": self.scheduled_date,
            "fire_date": self.scheduled_date,
            "date_updated": self.date_updated,
            "created_by": self.created_by,
            "lifecycle": self.lifecycle_status,
            "status": self.status,
            "team_id": self.team_id,
            "context_id": self.context_id if self.context_id else "PERSONAL",
            "last_updated_by": self.last_updated_by,
            "date_created": self.date_created,
            "posted_date": self.posted_date,
            "app_id": self.app_id,
            "account": self.account,
            "id": self.id,
            "type": self.TYPE,
            "service": self.service,
            "url": self.url,
            "failure_reason": self.failure_reason,
            "contents": {
                "spoilers": self.contents.spoilers,
                "original_content": self.contents.original_content,
                "nsfw": self.contents.nsfw,
                "link": self.contents.link,
                "flair": self.contents.flair,
                "title": self.contents.title,
                "content": self.contents.content,
                "subreddit": self.contents.subreddit,
                "send_replies_to_inbox": self.contents.send_replies_to_inbox,
            },
        }


@dataclass
class Content(BaseMetadata):

    TYPE = "content"

    status: str = "active"  # active or archived

    @property
    def sort_key(self):
        return f"{self.TYPE}_{self.id}"

    @property
    def composite_key(self):
        # TODO: Determine what content should be sorted by (alphabetical probably)
        return f"{self.TYPE}_{self.status}_{self.id}"

    @property
    def calendar_key(self) -> str:
        raise NotImplementedError


@dataclass
class ContentPost(PostableItemMixin, BaseMetadata):

    TYPE = "content"
    SECONDARY_TYPE = "post"

    content: Optional[Content] = None

    @property
    def sort_key(self):
        return f"{self.TYPE}_self.content.id_{self.id}"

    @property
    def composite_key(self):
        context_id = self.context_id if self.context_id else "PERSONAL"
        return f"{self.SECONDARY_TYPE}_{self.lifecycle_status}_{context_id}_{self.scheduled_date}_{self.id}"

    @property
    def calendar_key(self):
        context_id = self.context_id if self.context_id else "PERSONAL"
        return f"{self.SECONDARY_TYPE}_{context_id}_{self.scheduled_date}_{self.id}"


class SqsStandalonePostPayload(TypedDict):
    app_team_id: str
    sort_key: str
    id: str
    account: str
    contents: _DynamoPostContent


def generate_id():
    return str(uuid.uuid4())


def encode_post_id(post: DynamoStandalonePost):
    post_id = uuid.UUID(post["id"])
    short_post_id = shortuuid.encode(post_id)  # type: ignore
    prefix = _TYPE_TO_ENCODING_PREFIX[post["type"]]
    return f"{prefix}{short_post_id}"


def decode_post_id(id: str):
    prefix, short_post_id = id[:1], id[1:]
    type_ = _ENCODING_PREFIX_TO_TYPE[prefix]
    long_id = str(shortuuid.decode(short_post_id))  # type: ignore
    return f"{type_}_{long_id}"


_TYPE_TO_ENCODING_PREFIX = {"standalone": "s"}

_ENCODING_PREFIX_TO_TYPE = {
    value: key for key, value in _TYPE_TO_ENCODING_PREFIX.items()
}
