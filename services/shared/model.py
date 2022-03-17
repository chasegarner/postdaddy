import abc
import itertools
import re
from typing import Any, Generator, NamedTuple, Optional
import uuid

from dataclasses import dataclass, field, fields
from datetime import datetime, timedelta, timezone


# https://stackoverflow.com/a/7160778
URL_VALIDATOR = re.compile(
    r"^(?:http)s?://"  # http:// or https://
    r"(?:(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+(?:[A-Z]{2,6}\.?|[A-Z0-9-]{2,}\.?)|"  # domain...
    r"localhost|"  # localhost...
    r"\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})"  # ...or ip
    r"(?::\d+)?"  # optional port
    r"(?:/?|[/?]\S+)$",
    re.IGNORECASE,
)

# https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/lib/validator/validator.py#L1570
REDDIT_USERNAME_REGEX = re.compile(r"\A[\w-]{3,20}\Z")
REDDIT_TITLE_SIZE_LIMIT = 300
REDDIT_POST_SIZE_LIMIT = 40_000


ValidationResults = NamedTuple(
    "ValidationResults", [("succeeded", bool), ("problems", list[str])]
)


class PostStatus:
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in-progress"
    PENDING = "pending"
    POSTED = "posted"
    ERROR = "error"


class Validatable(metaclass=abc.ABCMeta):
    @abc.abstractmethod
    def perform_validation(self) -> Generator[str, None, None]:
        yield from ()


@dataclass
class BaseMetadata(Validatable, metaclass=abc.ABCMeta):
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

    def perform_validation(self):
        try:
            yield from super().perform_validation()
        except AttributeError:
            pass

    @abc.abstractproperty
    def sort_key(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def composite_key(self) -> str:
        raise NotImplementedError


@dataclass
class PostableItemMixin(Validatable):
    scheduled_date: str = ""
    posted_date: str = ""
    status: str = PostStatus.SCHEDULED

    def perform_validation(self):
        yield from super().perform_validation()
        yield from _validate_time_boundary(self.scheduled_date)


@dataclass
class StandalonePostContent(Validatable):

    account: Optional[str] = None
    title: Optional[str] = None
    content: Optional[str] = None
    link: Optional[str] = None
    subreddit: Optional[str] = None
    flair: Optional[str] = None
    send_replies_to_inbox: Optional[bool] = None
    nsfw: Optional[bool] = None
    spoilers: Optional[bool] = None
    original_content: Optional[bool] = None

    def validate_locally(self):
        problems = list(self.perform_validation())
        return ValidationResults(len(problems) == 0, problems)

    def perform_validation(self):
        try:
            yield from super().perform_validation()
        except AttributeError:
            pass
        yield from self._validate_mutually_exlusive_fields()
        yield from self._validate_required_fields()
        yield from self._validate_field_contents()

    def _validate_mutually_exlusive_fields(self):
        if self.content and self.link:
            yield "Post cannot contain both text content and a link; must only contain one"

    def _validate_required_fields(self):
        if _is_empty_or_none(self.account):
            yield "Post must be associated with a Reddit account"
        if _is_empty_or_none(self.title):
            yield "Post must contain a non-empty title"
        if _is_empty_or_none(self.content) and _is_empty_or_none(self.link):
            yield "Post must contain non-empty content (text or a link)"
        if _is_empty_or_none(self.subreddit):
            yield "Post must contain a destination subreddit"
        if _is_none(self.send_replies_to_inbox):
            yield "Post must specify if replies should be sent to the user's inbox"
        if _is_none(self.nsfw):
            yield "Post should specify if content is NSFW"
        if _is_none(self.spoilers):
            yield "Post should specify if it contains spoilers"
        if _is_none(self.original_content):
            yield "Post should specify if it's original content"

    def _validate_field_contents(self):
        if self.account and not REDDIT_USERNAME_REGEX.match(self.account):
            yield "Invalid Reddit account name"
        if self.title and len(self.title) > REDDIT_TITLE_SIZE_LIMIT:
            yield "Post title cannot exceed 300 characters"
        if self.content and len(self.content) > REDDIT_POST_SIZE_LIMIT:
            yield "Post content cannot exceed 40,000 characters"
        if self.link and not URL_VALIDATOR.match(self.link):
            yield "The provided link is not a valid URL"


@dataclass
class StandalonePost(PostableItemMixin, BaseMetadata):

    TYPE = "standalone"
    SECONDARY_TYPE = "post"

    # I don't like this default, but whatever
    contents: StandalonePostContent = StandalonePostContent()

    @property
    def sort_key(self):
        return f"{self.TYPE}_{self.id}"

    @property
    def composite_key(self):
        return f"{self.SECONDARY_TYPE}_{self.status}_{self.scheduled_date}_{self.id}"

    def validate_locally(self):
        problems = list(
            itertools.chain(
                super().perform_validation(), self.contents.perform_validation()
            )
        )
        return ValidationResults(len(problems) == 0, problems)


def _is_empty_or_none(value: Optional[str]):
    return value is None or value == ""


def _is_none(value: Any):
    return value is None


def _validate_time_boundary(iso_string: Optional[str]):
    # Validate that the time is a valid UTC string
    if not iso_string:
        yield "Post must contain a destination date and time"
        return
    try:
        date = datetime.strptime(iso_string, "%Y-%m-%dT%H:%M:%SZ")
        date = date.replace(tzinfo=timezone.utc)
    except ValueError:
        yield "Scheduled date format is invalid"
        return

    # Validate that the time is not in the past or within 10 minutes
    now = datetime.utcnow()
    now = now.replace(tzinfo=timezone.utc)
    if date <= now + timedelta(minutes=10):
        yield "Posts must be scheduled more than 10 minutes in advance"

    # Validate that seconds are unused
    if date.second != 0:
        yield "Posts cannot be scheduled with seconds granularity"

    # Validate the time is on a 5 minute boundary
    if date.minute % 5 != 0:
        yield "Scheduled date must be on a 5 minute boundary"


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
