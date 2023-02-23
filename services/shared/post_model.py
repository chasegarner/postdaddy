from decimal import Decimal
from enum import Enum
from typing import TypedDict, Literal, Optional, Union

from shared.analytics import DeletionCause
from shared.reddit.flair import UserVisibleLinkFlair


class _BaseComment(TypedDict, total=False):
    account: str


class _Comment(_BaseComment):
    body: str


class _CreatePostRequestPayload(TypedDict):
    title: str
    subreddit: str
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool
    text: Optional[str]
    link: Optional[str]
    file_id: Optional[str]
    comments: Optional[list[_Comment]]
    flair: Optional[str]


class _DeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: Optional[int]


class _CreatePostRequestOptional(TypedDict, total=False):
    ignore_warnings: bool


class CreatePostRequest(_CreatePostRequestOptional):
    account: str
    scheduled_date: str
    content: _CreatePostRequestPayload
    deletion_options: Optional[_DeletionOptions]


class MediaFileInfo(TypedDict):
    file_id: str
    transforms: str
    mime_type: str


class DisplayMediaFileInfo(TypedDict):
    file_id: str
    url: str


class _ComputedPostRequestInfoBase(TypedDict, total=False):
    flair: UserVisibleLinkFlair
    media_file_info: MediaFileInfo
    computed_time: Literal[True]
    loading_time: Literal[True]


class ComputedPostRequestInfo(_ComputedPostRequestInfoBase):
    subreddit_display_name: str


class _UserVisibleComputedPostRequestInfoBase(TypedDict, total=False):
    flair: UserVisibleLinkFlair
    media_file_info: DisplayMediaFileInfo
    computed_time: Literal[True]
    loading_time: Literal[True]


class UserVisibleComputedPostRequestInfo(_UserVisibleComputedPostRequestInfoBase):
    subreddit_display_name: str


class CsvCreatePostRequest(CreatePostRequest):
    csv_index: Union[int, Decimal]
    errors: Optional[dict[str, list[str]]]
    edited_after_upload: bool
    marked_as_scheduled: bool
    marked_as_deleted: bool
    use_best_time: bool


class CsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: Optional[ComputedPostRequestInfo]


class DisplayCsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: Optional[UserVisibleComputedPostRequestInfo]


class UpdatePendingImportRequest(TypedDict):
    post: CreatePostRequest
    import_id: str
    index: int


PostType = Literal["standalone", "content"]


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
    title: str
    subreddit: str
    normalized_subreddit: str
    flair: Optional[str]


class _LinkContent(TypedDict):
    type: Literal["link"]
    link: str


class _TextContent(TypedDict):
    type: Literal["text"]
    text: str


class _RawMediaContent(TypedDict):
    type: Literal["media"]
    info: MediaFileInfo


class _DisplayMediaContent(TypedDict):
    type: Literal["media"]
    info: DisplayMediaFileInfo


RawPostContent = Union[_TextContent, _LinkContent, _RawMediaContent]
DisplayPostContent = Union[_TextContent, _LinkContent, _DisplayMediaContent]


class RawDeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: Optional[int]


class DynamoPostContent(_PerSubredditPostOptions, _DefaultablePerSubredditPostOptions):
    body: RawPostContent
    comments: list[_Comment]


class UserVisiblePostContent(
    _PerSubredditPostOptions, _DefaultablePerSubredditPostOptions
):
    body: DisplayPostContent
    comments: list[_Comment]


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
    status: PostStatus
    lifecycle: LifecycleStatus
    last_updated_by: str
    date_created: str
    posted_date: Optional[str]
    id: str
    type: PostType
    service: Literal["reddit"]
    url: Optional[str]
    failure_reason: Optional[str]
    caveats: list[str]
    normalized_account: str


class UserEditableFieldsDynamoStandalonePost(_DynamoPostParameters):
    content: DynamoPostContent


class DynamoStandalonePost(_DynamoPostBase, UserEditableFieldsDynamoStandalonePost):
    from_csv: bool


class DynamoPostDeletion(TypedDict):
    principal_id: str
    sort_key: str
    analytics_sort_key: str
    reddit_id: str
    karma_threshold: Optional[int]
    account: str
    fire_date: str
    composite_key: str
    type: Literal["deletion"]


class UserVisiblePostBase(TypedDict):
    id: str
    content: UserVisiblePostContent
    date_created: str
    date_updated: str
    date_scheduled: str
    deletion_options: Optional[RawDeletionOptions]
    account: str
    # created_by: str
    # last_updated_by: str


class ScheduledUserVisiblePost(UserVisiblePostBase):
    status: Literal[PostStatus.SCHEDULED, PostStatus.RESCHEDULED, PostStatus.PENDING]
    lifecycle: Literal[LifecycleStatus.SCHEDULED]


class CompletedUserVisiblePost(UserVisiblePostBase):
    date_posted: str
    lifecycle: Literal[LifecycleStatus.COMPLETED]
    status: Literal[PostStatus.COMPLETED]
    link: str
    caveats: list[str]
    score: Union[int, Decimal]
    comments: Union[int, Decimal]
    last_refreshed: str
    deleted: bool
    deletion_cause: Optional[DeletionCause]


class FailedUserVisiblePost(UserVisiblePostBase):
    lifecycle: Literal[LifecycleStatus.ATTENTION]
    status: Literal[PostStatus.CANCELED, PostStatus.FAILED]
    date_attempted: str
    failure_reason: str


UserVisiblePost = Union[
    ScheduledUserVisiblePost, CompletedUserVisiblePost, FailedUserVisiblePost
]
