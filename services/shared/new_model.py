from datetime import datetime
from enum import Enum
from typing import TypedDict, Literal, Optional


## From create_standalone_post.py


class _InternalContentMixin(TypedDict, total=False):
    content: str
    link: str
    file_id: str
    comment: str
    flair: str


class _CreatePostRequestPayload(_InternalContentMixin):
    title: str
    subreddit: str
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool


class _DeletionOptionsOptional(TypedDict, total=False):
    karma_threshold: int


class _DeletionOptions(_DeletionOptionsOptional):
    interval_in_hours: int


class _CreatePostRequestOptional(TypedDict, total=False):
    deletion_options: _DeletionOptions
    ignore_warnings: bool


class CreatePostRequest(_CreatePostRequestOptional):
    account: str
    scheduled_date: datetime
    contents: _CreatePostRequestPayload


class UpdatePendingImportRequest(TypedDict):
    post: CreatePostRequest
    import_id: str
    index: int


## From model.py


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
    file_id: Optional[str]


class RawDeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: Optional[int]


class DynamoPostContent(
    _PerSubredditPostOptions, _PostContent, _DefaultablePerSubredditPostOptions
):
    comment: Optional[str]


class _DynamoPostParameters(TypedDict):
    deletion_options: Optional[RawDeletionOptions]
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


class UserEditableFieldsDynamoStandalonePost(_DynamoPostParameters):
    contents: DynamoPostContent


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
    marked_as_scheduled: bool
    id: str


class DynamoContentEntry(TypedDict):
    principal_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    date_updated: str
    created_by: str
    status: Literal["active", "archived"]
    contents: _PostContent
    default_post_options: _DefaultablePerSubredditPostOptions
    last_updated_by: str
    date_created: str
    default_account: Optional[str]
    id: str
    type: str
