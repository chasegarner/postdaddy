from decimal import Decimal
from enum import Enum
from typing import Literal, NotRequired, TypedDict

from shared.analytics import DeletionCause
from shared.content.filesystem import ContentType
from shared.reddit.flair import UserVisibleLinkFlair


class _Comment(TypedDict):
    body: str
    account: NotRequired[str]


class _CreatePostRequestPayload(TypedDict):
    title: str
    subreddit: str
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool
    text: str | None
    link: str | None
    file_id: str | None
    comments: list[_Comment] | None
    flair: str | None


class DeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: int | None


class CreatePostRequest(TypedDict):
    account: str
    scheduled_date: str
    content: _CreatePostRequestPayload
    deletion_options: DeletionOptions | None
    ignore_warnings: NotRequired[bool]
    guardrails: NotRequired[bool]


class MediaFileInfo(TypedDict):
    file_id: str
    transforms: str | None
    file_type: ContentType
    mime_type: str


class DisplayMediaFileInfo(TypedDict):
    file_id: str
    url: str
    file_type: ContentType
    mime_type: str


class ComputedPostRequestInfo(TypedDict):
    subreddit_display_name: str
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[MediaFileInfo]
    computed_time: NotRequired[Literal[True]]
    loading_time: NotRequired[Literal[True]]


class UserVisibleComputedPostRequestInfo(TypedDict):
    subreddit_display_name: str
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[DisplayMediaFileInfo]
    computed_time: NotRequired[Literal[True]]
    loading_time: NotRequired[Literal[True]]


class CsvCreatePostRequest(CreatePostRequest):
    csv_index: int | Decimal
    errors: dict[str, list[str]] | None
    edited_after_upload: bool
    marked_as_scheduled: bool
    marked_as_deleted: bool
    use_best_time: bool


class CsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: ComputedPostRequestInfo | None


class DisplayCsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: UserVisibleComputedPostRequestInfo | None


class UpdatePendingImportRequest(TypedDict):
    post: CreatePostRequest
    import_id: str
    index: int


PostType = Literal["standalone", "content"]


class LifecycleStatus(str, Enum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    ATTENTION = "attention"
    # TODO (PD-7): Drafts not yet implemented
    DRAFT = "draft"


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
    flair: str | None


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


RawPostContent = _TextContent | _LinkContent | _RawMediaContent
DisplayPostContent = _TextContent | _LinkContent | _DisplayMediaContent


class RawDeletionOptions(TypedDict):
    interval_in_hours: int
    karma_threshold: int | None


class DynamoPostContent(_PerSubredditPostOptions, _DefaultablePerSubredditPostOptions):
    body: RawPostContent
    comments: list[_Comment]


class UserVisiblePostContent(
    _PerSubredditPostOptions, _DefaultablePerSubredditPostOptions
):
    body: DisplayPostContent
    comments: list[_Comment]


class _DynamoPostParameters(TypedDict):
    deletion_options: RawDeletionOptions | None
    scheduled_date: str
    account: str


ThirdPartyUploadProvider = Literal["imgur", "redgifs", "imgvault"]


class PostContentUploadInfo(TypedDict):
    url: str
    provider: ThirdPartyUploadProvider
    username: NotRequired[str]
    deleted: NotRequired[Literal[True]]


class _DynamoPostBase(TypedDict):
    entity_id: str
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
    posted_date: str | None
    id: str
    type: PostType
    service: Literal["reddit"]
    url: str | None
    failure_reason: str | None
    caveats: list[str]
    normalized_account: str
    upload: PostContentUploadInfo | None


class UserEditableFieldsDynamoStandalonePost(_DynamoPostParameters):
    content: DynamoPostContent


class DynamoStandalonePost(_DynamoPostBase, UserEditableFieldsDynamoStandalonePost):
    from_csv: bool


class DynamoPostDeletion(TypedDict):
    entity_id: str
    sort_key: str
    analytics_sort_key: str
    reddit_id: str
    karma_threshold: int | None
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
    deletion_options: RawDeletionOptions | None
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
    score: int | Decimal
    comments: int | Decimal
    last_refreshed: str
    deleted: bool
    deletion_cause: DeletionCause | None
    upload: PostContentUploadInfo | None


class FailedUserVisiblePost(UserVisiblePostBase):
    lifecycle: Literal[LifecycleStatus.ATTENTION]
    status: Literal[PostStatus.CANCELED, PostStatus.FAILED]
    date_attempted: str
    failure_reason: str


UserVisiblePost = (
    ScheduledUserVisiblePost | CompletedUserVisiblePost | FailedUserVisiblePost
)


PostCaveats = Literal["missing_flair", "comment_failed", "oc_failed"]
