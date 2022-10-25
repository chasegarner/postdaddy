import abc
from dataclasses import dataclass
from enum import Enum
from typing import Literal, Optional, TypedDict, Union
import uuid

import shortuuid

from .error import PreconditionError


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
    DELETED = "deleted"  # TODO: Analytics should activate this status
    DELETED_ON_APP = "deleted-on-app"
    DELETED_BY_AUTODELETE = "deleted-by-autodelete"


class ContentStatus(str, Enum):
    ACTIVE = "active"
    ARCHIVED = "archived"


class _DefaultablePerSubredditPostOptions(TypedDict):
    spoilers: bool
    original_content: bool
    nsfw: bool
    send_replies_to_inbox: bool


class _PerSubredditPostOptions(TypedDict):
    subreddit: str
    flair: Optional[str]


class _PostContent(TypedDict):
    link: Optional[str]
    title: str
    content: Optional[str]


class _DeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: Optional[int]


class _DynamoPostContent(
    _PerSubredditPostOptions, _PostContent, _DefaultablePerSubredditPostOptions
):
    comment: Optional[str]


class _DynamoPostParameters(TypedDict):
    deletion_options: Optional[_DeletionOptions]
    scheduled_date: str
    account: str


class _DynamoPostBase(TypedDict):
    principal_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    fire_date: str
    date_updated: str
    created_by: str
    status: str
    lifecycle: str
    last_updated_by: str
    date_created: str
    posted_date: Optional[str]
    id: str
    type: Literal["standalone", "content"]
    service: Literal["reddit"]
    url: Optional[str]
    failure_reason: Optional[str]
    deletion_date: Optional[str]


class UserEditableFieldsDynamoStandalonePost(_DynamoPostParameters):
    contents: _DynamoPostContent


class DynamoStandalonePost(_DynamoPostBase, UserEditableFieldsDynamoStandalonePost):
    from_csv: bool


class DynamoContentPost(_DynamoPostBase, _DynamoPostParameters):
    content_sort_key: str
    secondary_type: str
    subreddit_options: _PerSubredditPostOptions
    title: Optional[str]
    post_options: Optional[_DefaultablePerSubredditPostOptions]


class _DynamoStandalonePostPartialImportOptionalFields(TypedDict, total=False):
    errors: dict[str, list[str]]


class DynamoStandalonePostPartialImport(
    UserEditableFieldsDynamoStandalonePost,
    _DynamoStandalonePostPartialImportOptionalFields,
):
    csv_index: int
    edited_after_upload: bool
    marked_as_deleted: bool


class DynamoContentEntry(TypedDict):
    principal_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    date_updated: str
    created_by: str
    status: ContentStatus
    contents: _PostContent
    default_post_options: _DefaultablePerSubredditPostOptions
    last_updated_by: str
    date_created: str
    default_account: Optional[str]
    id: str
    type: str


class DynamoPostDeletion(TypedDict):
    principal_id: str
    sort_key: str
    target_sort_key: str
    url: str
    karma_threshold: Optional[int]
    account: str
    fire_date: str
    composite_key: str
    type: Literal["deletion"]


@dataclass
class BaseMetadata(metaclass=abc.ABCMeta):
    id: str
    principal_id: str
    context_id: str
    date_created: str
    # TODO?: Maybe split up into "authored_by" and "submitted_by" for CSV import feature
    created_by: str
    date_updated: str
    last_updated_by: str
    from_csv: bool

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
class CsvImportMetadata:
    row_number: int
    modified_in_agent: bool
    import_id: str


@dataclass
class DeletionOptions:
    interval_in_hours: int
    karma_threshold: Optional[int]


@dataclass
class PostableItemParameters:
    account: str
    scheduled_date: str
    deletion_options: Optional[DeletionOptions]


@dataclass
class PostableItemMetadata:
    posted_date: Optional[str]
    url: Optional[str]
    lifecycle_status: LifecycleStatus
    status: str
    service: Literal["reddit"]
    failure_reason: Optional[str]
    deletion_date: Optional[str]


@dataclass
class PostableItemMixin(PostableItemParameters, PostableItemMetadata):
    pass


@dataclass
class BaseContent:
    title: str
    content: Optional[str]
    link: Optional[str]


@dataclass
class DefaultablePostOptions:
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool


@dataclass
class SubredditOptions:
    subreddit: str
    flair: Optional[str]


@dataclass
class CommentOptions:
    comment: Optional[str]


@dataclass
class StandalonePostContent(
    BaseContent, DefaultablePostOptions, SubredditOptions, CommentOptions
):
    def as_dict(self) -> _DynamoPostContent:
        return {
            "spoilers": self.spoilers,
            "original_content": self.original_content,
            "nsfw": self.nsfw,
            "link": self.link,
            "flair": self.flair,
            "title": self.title,
            "content": self.content,
            "subreddit": self.subreddit,
            "send_replies_to_inbox": self.send_replies_to_inbox,
            "comment": self.comment,
        }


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
        context_id = self.context_id
        return f"{self.SECONDARY_TYPE}_{self.lifecycle_status}_{context_id}_{self.scheduled_date}_{self.id}"

    @property
    def calendar_key(self):
        context_id = self.context_id
        return f"{self.SECONDARY_TYPE}_{context_id}_{self.scheduled_date}_{self.id}"

    def as_dict(self) -> DynamoStandalonePost:
        dict_version: DynamoStandalonePost = {
            "principal_id": self.principal_id,
            "sort_key": self.sort_key,
            "composite_key": self.composite_key,
            "calendar_key": self.calendar_key,
            "scheduled_date": self.scheduled_date,
            "fire_date": self.scheduled_date,
            "date_updated": self.date_updated,
            "created_by": self.created_by,
            "lifecycle": self.lifecycle_status,
            "status": self.status,
            "context_id": self.context_id,
            "last_updated_by": self.last_updated_by,
            "date_created": self.date_created,
            "posted_date": self.posted_date,
            "account": self.account,
            "id": self.id,
            "type": self.TYPE,
            "service": self.service,
            "url": self.url,
            "failure_reason": self.failure_reason,
            "deletion_options": None,
            "deletion_date": self.deletion_date,
            "contents": self.contents.as_dict(),
            "from_csv": self.from_csv,
        }
        if self.deletion_options is not None:
            dict_version["deletion_options"] = {
                "karma_threshold": self.deletion_options.karma_threshold,
                "interval_in_hours": self.deletion_options.interval_in_hours,
            }
        return dict_version


@dataclass
class StandalonePostStub:
    content: StandalonePostContent
    post_parameters: PostableItemParameters
    csv_index: Optional[int] = None
    errors: Optional[dict[str, list[str]]] = None
    edited_after_upload: Optional[bool] = None
    marked_as_deleted: Optional[bool] = None

    def as_import_dict(self) -> DynamoStandalonePostPartialImport:
        rv: DynamoStandalonePostPartialImport = {
            "csv_index": self.csv_index or -1,
            "deletion_options": {
                "interval_in_hours": self.post_parameters.deletion_options.interval_in_hours,
                "karma_threshold": self.post_parameters.deletion_options.karma_threshold,
            }
            if self.post_parameters.deletion_options
            else None,
            "scheduled_date": self.post_parameters.scheduled_date,
            "account": self.post_parameters.account,
            "contents": self.content.as_dict(),
            "edited_after_upload": self.edited_after_upload or False,
            "marked_as_deleted": self.marked_as_deleted or False,
        }
        if self.errors:
            rv["errors"] = self.errors
        return rv

    @classmethod
    def from_import_dict(cls, dynamo_dict: DynamoStandalonePostPartialImport):
        if dynamo_dict.get("errors") is not None:
            raise PreconditionError(
                "We shouldn't get here since partial imports with errors shouldn't be converted to completed posts."
            )

        content = StandalonePostContent(**dynamo_dict["contents"])
        if dynamo_dict["deletion_options"] is None:
            deletion_options = None
        else:
            deletion_options = DeletionOptions(**dynamo_dict["deletion_options"])
        params = PostableItemParameters(
            dynamo_dict["account"], dynamo_dict["scheduled_date"], deletion_options
        )

        return cls(
            content=content,
            post_parameters=params,
            csv_index=dynamo_dict["csv_index"],
            errors=None,
            edited_after_upload=dynamo_dict["edited_after_upload"],
            marked_as_deleted=dynamo_dict["marked_as_deleted"],
        )


@dataclass
class Content(BaseMetadata):

    TYPE = "content"

    name: str
    content: BaseContent
    default_post_options: DefaultablePostOptions
    default_account: Optional[str]
    status: ContentStatus = ContentStatus.ACTIVE

    @property
    def sort_key(self):
        # TODO: Should context_id appear here for all object types?
        return f"{self.TYPE}_{self.id}"

    @property
    def composite_key(self):
        # This key sorts alphabetically
        context_id = self.context_id
        return f"{self.TYPE}_{self.status}_{context_id}_{self.name}_{self.id}"

    @property
    def calendar_key(self) -> str:
        # This key sorts by creation date
        context_id = self.context_id
        return f"{self.TYPE}_{self.status}_{context_id}_{self.date_created}_{self.id}"

    def as_dict(self) -> DynamoContentEntry:
        rv: DynamoContentEntry = {
            "principal_id": self.principal_id,
            "context_id": self.context_id,
            "sort_key": self.sort_key,
            "composite_key": self.composite_key,
            "calendar_key": self.calendar_key,
            "date_updated": self.date_updated,
            "created_by": self.created_by,
            "status": self.status,
            "contents": {
                "link": self.content.link,
                "title": self.content.title,
                "content": self.content.content,
            },
            "default_post_options": {
                "spoilers": self.default_post_options.spoilers,
                "original_content": self.default_post_options.original_content,
                "nsfw": self.default_post_options.nsfw,
                "send_replies_to_inbox": self.default_post_options.send_replies_to_inbox,
            },
            "last_updated_by": self.last_updated_by,
            "date_created": self.date_created,
            "default_account": self.default_account,
            "id": self.id,
            "type": self.TYPE,
        }
        return rv


@dataclass
class ContentPost(PostableItemMixin, BaseMetadata):

    TYPE = "content"
    SECONDARY_TYPE = "post"

    content_sort_key: str
    subreddit_options: SubredditOptions
    title: Optional[str]  # title override
    post_options: Optional[DefaultablePostOptions]

    @property
    def sort_key(self):
        return f"{self.TYPE}_{self.id}"

    @property
    def composite_key(self):
        context_id = self.context_id
        return f"{self.SECONDARY_TYPE}_{self.lifecycle_status}_{context_id}_{self.scheduled_date}_{self.id}"

    @property
    def calendar_key(self):
        context_id = self.context_id
        return f"{self.SECONDARY_TYPE}_{context_id}_{self.scheduled_date}_{self.id}"

    def as_dict(self) -> DynamoContentPost:
        if self.post_options:
            opt: Optional[_DefaultablePerSubredditPostOptions] = {
                "nsfw": self.post_options.nsfw,
                "original_content": self.post_options.original_content,
                "spoilers": self.post_options.spoilers,
                "send_replies_to_inbox": self.post_options.send_replies_to_inbox,
            }
        else:
            opt = None
        rv: DynamoContentPost = {
            "principal_id": self.principal_id,
            "sort_key": self.sort_key,
            "composite_key": self.composite_key,
            "calendar_key": self.calendar_key,
            "scheduled_date": self.scheduled_date,
            "fire_date": self.scheduled_date,
            "date_updated": self.date_updated,
            "created_by": self.created_by,
            "lifecycle": self.lifecycle_status,
            "status": self.status,
            "context_id": self.context_id,
            "last_updated_by": self.last_updated_by,
            "date_created": self.date_created,
            "posted_date": self.posted_date,
            "account": self.account,
            "id": self.id,
            "type": self.TYPE,
            "secondary_type": self.SECONDARY_TYPE,
            "service": self.service,
            "url": self.url,
            "failure_reason": self.failure_reason,
            "content_sort_key": self.content_sort_key,
            "title": self.title,
            "post_options": opt,
            "deletion_options": None,
            "deletion_date": self.deletion_date,
            "subreddit_options": {
                "subreddit": self.subreddit_options.subreddit,
                "flair": self.subreddit_options.flair,
            },
        }
        if self.deletion_options is not None:
            rv["deletion_options"] = {
                "karma_threshold": self.deletion_options.karma_threshold,
                "interval_in_hours": self.deletion_options.interval_in_hours,
            }
        return rv


class SqsStandalonePostPayload(TypedDict):
    event_type: Literal["post"]
    principal_id: str
    sort_key: str
    id: str
    account: str
    contents: _DynamoPostContent
    deletion_options: Optional[_DeletionOptions]


class SqsPostDeletionPayload(TypedDict):
    event_type: Literal["deletion"]
    principal_id: str
    target_sort_key: str
    account: str
    url: str
    karma_threshold: Optional[int]


SqsPostMessageTypes = Union[SqsStandalonePostPayload, SqsPostDeletionPayload]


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
