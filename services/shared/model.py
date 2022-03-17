import abc
from typing import Optional
import uuid

from dataclasses import dataclass


class PostStatus:
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in-progress"
    PENDING = "pending"
    POSTED = "posted"
    ERROR = "error"


@dataclass
class BaseMetadata(metaclass=abc.ABCMeta):
    id: str
    app_id: str
    team_id: str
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


@dataclass
class PostableItemMixin:
    account: str
    scheduled_date: str
    posted_date: Optional[str]
    status: str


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
        return f"{self.SECONDARY_TYPE}_{self.status}_{self.scheduled_date}_{self.id}"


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
        return f"{self.SECONDARY_TYPE}_{self.status}_{self.scheduled_date}_{self.id}"


def generate_id():
    return str(uuid.uuid4())
