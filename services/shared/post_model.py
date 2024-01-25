from decimal import Decimal
from enum import StrEnum
from typing import Literal, NotRequired, TypedDict

from shared.content.filesystem import ContentClassification, ContentType
from shared.reddit.flair import UserVisibleLinkFlair


class RedditMediaUploadDestination(StrEnum):
    DIRECT = "Direct"
    IMGVAULT = "imgvau.lt"
    REDGIFS = "RedGIFs"


class Comment(TypedDict):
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
    comments: list[Comment] | None
    flair: str | None


class RedditDeletionOptions(TypedDict):
    interval_in_hours: int | Decimal
    karma_threshold: int | Decimal | None


class CreatePostRequest(TypedDict):
    account: str
    scheduled_date: str
    content: _CreatePostRequestPayload
    deletion_options: RedditDeletionOptions | None
    bypass_warnings: NotRequired[bool]
    guardrails: NotRequired[bool]


class _PostEmbededMediaFileInfo(TypedDict):
    file_id: str
    transforms: str | None
    file_type: ContentType
    mime_type: str


class _MediaFileInfoForUiDisplay(TypedDict):
    file_id: str
    url: str
    file_type: ContentType
    mime_type: str
    classification: ContentClassification


class AllValidationMediaFileInfo(TypedDict):
    embeded: _PostEmbededMediaFileInfo
    display: _MediaFileInfoForUiDisplay


class ComputedPostRequestInfoForScheduler(TypedDict):
    subreddit_display_name: str
    subreddit_media_destination: RedditMediaUploadDestination | None
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[_PostEmbededMediaFileInfo]


class UserVisibleComputedPostRequestInfo(TypedDict):
    subreddit_display_name: str
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[_MediaFileInfoForUiDisplay]
    computed_time: NotRequired[Literal[True]]
    loading_time: NotRequired[Literal[True]]


class AllComputedRequestInfo(TypedDict):
    subreddit_display_name: str
    subreddit_media_destination: RedditMediaUploadDestination | None
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[AllValidationMediaFileInfo]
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
    display: ComputedPostRequestInfoForScheduler | None


class DisplayCsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: UserVisibleComputedPostRequestInfo | None


class AllCsvValidatedPostStub(TypedDict):
    data: CsvCreatePostRequest
    display: AllComputedRequestInfo | None


class UpdatePendingImportRequest(TypedDict):
    post: CreatePostRequest
    import_id: str
    index: int


PostType = Literal["standalone", "content"]


class LifecycleStatus(StrEnum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    ATTENTION = "attention"
    DRAFT = "draft"


class PostStatus(StrEnum):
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
    info: _PostEmbededMediaFileInfo


class _DisplayMediaContent(TypedDict):
    type: Literal["media"]
    info: _MediaFileInfoForUiDisplay


RawPostContent = _TextContent | _LinkContent | _RawMediaContent
DisplayPostContent = _TextContent | _LinkContent | _DisplayMediaContent


class DynamoPostContent(_PerSubredditPostOptions, _DefaultablePerSubredditPostOptions):
    account: str
    normalized_account: str
    body: RawPostContent
    comments: list[Comment]


class UserVisiblePostContent(
    _PerSubredditPostOptions, _DefaultablePerSubredditPostOptions
):
    body: DisplayPostContent
    comments: list[Comment]


class _DynamoPostParameters(TypedDict):
    deletion_options: RedditDeletionOptions | None
    scheduled_date: str


ThirdPartyUploadProvider = Literal["imgur", "redgifs", "imgvault"]


class PostContentUploadInfo(TypedDict):
    url: str
    provider: ThirdPartyUploadProvider
    username: NotRequired[str]
    deleted: NotRequired[Literal[True]]


class _DynamoPostBaseAllTypes(TypedDict):
    entity_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    date_updated: str
    created_by: str
    last_updated_by: str
    date_created: str
    posted_date: str | None
    id: str
    type: PostType
    service: Literal["reddit"]
    url: str | None
    caveats: list[str]
    upload: PostContentUploadInfo | None


class DeletionCause(StrEnum):
    DELETED_BY_AUTODELETE = "autodelete"
    DELETED_IN_APP = "app"
    DELETED_ON_REDDIT = "deleted"
    REMOVED_ON_REDDIT = "removed"


class RedditSummarizedPostAnalytics(TypedDict):
    score: int | Decimal
    comment_count: int | Decimal
    last_refreshed: str
    times_refreshed: int | Decimal
    deleted: bool
    deletion_cause: DeletionCause | None


class OptionalRedditSummarizedPostAnalytics(TypedDict, total=False):
    score: int | Decimal
    comment_count: int | Decimal
    last_refreshed: str
    times_refreshed: int | Decimal
    deleted: bool
    deletion_cause: DeletionCause | None


# TODO: Allow canceling post autodeletion
class AutoPostDeletionInfo(TypedDict):
    canceled: bool
    fire_date: str
    failed: NotRequired[bool]


class _CompletedDynamoPostBase(_DynamoPostBaseAllTypes):
    lifecycle: Literal[LifecycleStatus.COMPLETED]
    fire_date: str
    status: PostStatus
    analytics: RedditSummarizedPostAnalytics
    autodelete: NotRequired[AutoPostDeletionInfo]


class _AttentionDynamoPostBase(_DynamoPostBaseAllTypes):
    lifecycle: Literal[LifecycleStatus.ATTENTION]
    fire_date: str
    status: PostStatus
    failure_codes: list[str]


class _ScheduledDynamoPostBase(_DynamoPostBaseAllTypes):
    lifecycle: Literal[LifecycleStatus.SCHEDULED]
    fire_date: str
    status: PostStatus


class _DraftDynamoPostBase(_DynamoPostBaseAllTypes):
    lifecycle: Literal[LifecycleStatus.DRAFT]
    status: Literal["draft"]


# class _OtherDynamoPostBase(_DynamoPostBaseAllTypes):
#     lifecycle: Literal[LifecycleStatus.DRAFT, LifecycleStatus.SCHEDULED]


class UserEditableFieldsDynamoStandalonePost(_DynamoPostParameters):
    content: DynamoPostContent


class CompletedDynamoStandalonePost(
    _CompletedDynamoPostBase, UserEditableFieldsDynamoStandalonePost
):
    from_csv: bool


class FailedDynamoStandalonePost(
    _AttentionDynamoPostBase, UserEditableFieldsDynamoStandalonePost
):
    from_csv: bool


class ScheduledDynamoStandalonePost(
    _ScheduledDynamoPostBase, UserEditableFieldsDynamoStandalonePost
):
    from_csv: bool


class DraftDynamoStandalonePost(
    _DraftDynamoPostBase, UserEditableFieldsDynamoStandalonePost
):
    from_csv: bool


DynamoStandalonePost = (
    CompletedDynamoStandalonePost
    | ScheduledDynamoStandalonePost
    | FailedDynamoStandalonePost
    | DraftDynamoStandalonePost
)


class _PostDeletionBase(TypedDict):
    entity_id: str
    sort_key: str
    # composite_key required for fire_date index
    composite_key: str
    post_sort_key: str
    analytics_sort_key: str
    fire_date: str
    type: Literal["deletion"]


class _RedditPostDeletionInfo(TypedDict):
    reddit_id: str
    karma_threshold: int | None
    account: str


class DynamoPostDeletion(_PostDeletionBase):
    deletion: _RedditPostDeletionInfo
    service: Literal["reddit"]


class UserVisiblePostBase(TypedDict):
    id: str
    content: UserVisiblePostContent
    date_created: str
    date_updated: str
    date_scheduled: str
    deletion_options: RedditDeletionOptions | None
    account: str
    # created_by: str
    # last_updated_by: str


class ScheduledUserVisiblePost(UserVisiblePostBase):
    status: Literal[PostStatus.SCHEDULED, PostStatus.RESCHEDULED, PostStatus.PENDING]
    lifecycle: Literal[LifecycleStatus.SCHEDULED]


class DraftUserVisiblePost(UserVisiblePostBase):
    status: Literal["draft"]
    lifecycle: Literal[LifecycleStatus.DRAFT]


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
    failure_codes: list[str]


UserVisiblePost = (
    ScheduledUserVisiblePost
    | DraftUserVisiblePost
    | CompletedUserVisiblePost
    | FailedUserVisiblePost
)


PostCaveats = Literal[
    "missing_flair",
    "comment_failed",
    "oc_failed",
    "analytics_failed",
    "deletion_schedule_failed",
]


class _BasePostAnalyicsRow(TypedDict):
    # The user or team ID
    entity_id: str
    # Used for generating the analytics view
    # "analytics_<context_id>_<post_date>_<post_uuid>"
    sort_key: str
    # composite_key required for fire_date index
    composite_key: str
    post_sort_key: str
    posted_date: str
    last_refreshed: str
    times_refreshed: int | Decimal
    deleted: bool
    fire_date: str | None
    type: Literal["analytics"]


class _RedditPostAnalytics(TypedDict):
    account: str
    subreddit: str
    post_title: str
    score: int | Decimal
    comment_count: int | Decimal
    reddit_id: str
    deletion_cause: DeletionCause | None
    url: str


class RedditPostAnalyticsRow(_BasePostAnalyicsRow):
    service: Literal["reddit"]
    analytics: _RedditPostAnalytics


RedditRowTypes = RedditPostAnalyticsRow | DynamoStandalonePost | DynamoPostDeletion


CancelPostFailureCode = Literal[
    "PD_MORE_THAN_ONE_POST_IN_TIMESLOT",
    "PD_POST_LIMIT_EXCEEDED",
    "PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED",
]


SubmitPostFailureCode = Literal[
    "PD_APPLICATION_ERROR",
    "PD_MEDIA_MISSING",
    "PD_REDDIT_ACCOUNT_REMOVED",
    "PD_REDDIT_ACCOUNT_SUSPENDED",
    "PD_REDDIT_AUTH_REVOKED",
    "PD_REDDIT_SUBREDDIT_NOEXIST",
    "PD_REDDIT_SUBREDDIT_LOAD_FAILED",
    "PD_REDDIT_SUBREDDIT_USER_NOT_AUTHORIZED",
    "PD_REDGIFS_NOT_LINKED",
]


AutomatedDeletionFailureCode = Literal[
    "PD_REDDIT_ACCOUNT_REMOVED",
    "PD_REDDIT_ACCOUNT_SUSPENDED",
    "PD_REDDIT_AUTH_REVOKED",
    "PD_REDDIT_DELETE_POST_FAILED",
    "PD_REDDIT_LOAD_POST_FAILED",
    "PD_REDDIT_UNAVAILABLE",
]
