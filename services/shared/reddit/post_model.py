from decimal import Decimal
from enum import StrEnum
from typing import Literal, NotRequired, ReadOnly, TypedDict

from shared.content.filesystem import ContentClassification, ContentType
from shared.post_model import (
    AnalyticsMetadataBase,
    AttentionPostMixin,
    CompletedPostMixin,
    DeletionMetadataBase,
    DraftPostMixin,
    LifecycleStatus,
    PostMetadataBase,
    PostStatus,
    ScheduledPostMixin,
)
from shared.reddit.flair import UserVisibleLinkFlair


class RedditMediaUploadDestination(StrEnum):
    DIRECT = "Direct"
    IMGVAULT = "imgvau.lt"
    REDGIFS = "RedGIFs"


class Comment(TypedDict):
    body: ReadOnly[str]
    account: ReadOnly[NotRequired[str]]


class _CreateRedditPostRequestContent(TypedDict):
    title: ReadOnly[str]
    subreddit: str  # Whitelisted (ideally temporarily, for normalization purposes)
    send_replies_to_inbox: ReadOnly[bool]
    nsfw: ReadOnly[bool]
    spoilers: ReadOnly[bool]
    original_content: ReadOnly[bool]
    text: ReadOnly[str | None]
    link: ReadOnly[str | None]
    file_id: str | None  # Whitelisted (ideally temporarily, for normalization purposes)
    comments: ReadOnly[list[Comment] | None]
    flair: str | None  # Whitelisted (ideally temporarily, for normalization purposes)


class RedditDeletionOptions(TypedDict):
    interval_in_hours: ReadOnly[int | Decimal]
    karma_threshold: ReadOnly[int | Decimal | None]


class CreateRedditPostRequest(TypedDict):
    account: str  # Whitelisted (ideally temporarily, for normalization purposes)
    # To handle 1) best time replacements, 2) CSV post timezone is adjusted
    # to client's current timezone when post moves from staged to imported
    scheduled_date: str  # Whitelisted (ideally temporarily, for normalization purposes)
    content: ReadOnly[_CreateRedditPostRequestContent]
    deletion_options: ReadOnly[RedditDeletionOptions | None]
    bypass_warnings: ReadOnly[NotRequired[bool]]
    guardrails: ReadOnly[NotRequired[bool]]


class _PostEmbededMediaFileInfo(TypedDict):
    file_id: ReadOnly[str]
    transforms: ReadOnly[str | None]
    file_type: ReadOnly[ContentType]
    mime_type: ReadOnly[str]


class _MediaFileInfoForUiDisplay(TypedDict):
    file_id: ReadOnly[str]
    url: ReadOnly[str]
    file_type: ReadOnly[ContentType]
    mime_type: ReadOnly[str]
    classification: ReadOnly[ContentClassification]


class AllValidationMediaFileInfo(TypedDict):
    embeded: ReadOnly[_PostEmbededMediaFileInfo]
    display: ReadOnly[_MediaFileInfoForUiDisplay]


class ComputedRedditPostRequestInfoForScheduler(TypedDict):
    subreddit_display_name: ReadOnly[str]
    subreddit_media_destination: ReadOnly[RedditMediaUploadDestination | None]
    flair: NotRequired[UserVisibleLinkFlair]  # Whitelisted (for normalization)
    media_file_info: NotRequired[_PostEmbededMediaFileInfo]  # Whitelisted


class UserVisibleComputedRedditPostRequestInfo(TypedDict):
    subreddit_display_name: ReadOnly[str]
    flair: NotRequired[UserVisibleLinkFlair]  # Whitelisted
    media_file_info: NotRequired[_MediaFileInfoForUiDisplay]  # Whitelisted
    computed_time: NotRequired[Literal[True]]  # Whitelisted
    loading_time: NotRequired[Literal[True]]  # Whitelisted


class AllComputedRedditPostRequestInfo(TypedDict):
    subreddit_display_name: ReadOnly[str]
    subreddit_media_destination: ReadOnly[RedditMediaUploadDestination | None]
    flair: NotRequired[UserVisibleLinkFlair]  # Whitelisted
    media_file_info: NotRequired[AllValidationMediaFileInfo]  # Whitelisted
    computed_time: NotRequired[Literal[True]]  # Whitelisted
    loading_time: NotRequired[Literal[True]]  # Whitelisted


class CsvCreateRedditPostRequest(CreateRedditPostRequest):
    csv_index: ReadOnly[int | Decimal]
    errors: dict[str, list[str]] | None  # Whitelisted (since errors are dynamic)
    edited_after_upload: ReadOnly[bool]
    marked_as_scheduled: bool  # Whitelisted
    marked_as_deleted: ReadOnly[bool]
    use_best_time: ReadOnly[bool]


class CsvValidatedRedditPostStub(TypedDict):
    data: ReadOnly[CsvCreateRedditPostRequest]
    display: ReadOnly[ComputedRedditPostRequestInfoForScheduler | None]


class DisplayCsvValidatedRedditPostStub(TypedDict):
    data: ReadOnly[CsvCreateRedditPostRequest]
    display: ReadOnly[UserVisibleComputedRedditPostRequestInfo | None]


class AllCsvValidatedRedditPostStub(TypedDict):
    data: ReadOnly[CsvCreateRedditPostRequest]
    display: ReadOnly[AllComputedRedditPostRequestInfo | None]


class UpdatePendingRedditImportRequest(TypedDict):
    post: ReadOnly[CreateRedditPostRequest]
    import_id: ReadOnly[str]
    index: ReadOnly[int]


class _DefaultablePerSubredditPostOptions(TypedDict):
    spoilers: ReadOnly[bool]
    original_content: ReadOnly[bool]
    nsfw: ReadOnly[bool]
    send_replies_to_inbox: ReadOnly[bool]


class _PerSubredditPostOptions(TypedDict):
    title: ReadOnly[str]
    subreddit: ReadOnly[str]
    normalized_subreddit: ReadOnly[str]
    flair: ReadOnly[str | None]


class _LinkContent(TypedDict):
    type: ReadOnly[Literal["link"]]
    link: ReadOnly[str]


class _TextContent(TypedDict):
    type: ReadOnly[Literal["text"]]
    text: ReadOnly[str]


class _RawMediaContent(TypedDict):
    type: ReadOnly[Literal["media"]]
    info: ReadOnly[_PostEmbededMediaFileInfo]


class _DisplayMediaContent(TypedDict):
    type: ReadOnly[Literal["media"]]
    info: ReadOnly[_MediaFileInfoForUiDisplay]


RawRedditPostContent = _TextContent | _LinkContent | _RawMediaContent
DisplayRedditPostContent = _TextContent | _LinkContent | _DisplayMediaContent


class _RedditPostContent(_PerSubredditPostOptions, _DefaultablePerSubredditPostOptions):
    account: ReadOnly[str]
    normalized_account: ReadOnly[str]
    body: ReadOnly[RawRedditPostContent]
    comments: ReadOnly[list[Comment]]


class UserVisibleRedditPostContent(
    _PerSubredditPostOptions, _DefaultablePerSubredditPostOptions
):
    body: ReadOnly[DisplayRedditPostContent]
    comments: ReadOnly[list[Comment]]


RedditThirdPartyUploadProvider = Literal["imgur", "redgifs", "imgvault"]


class RedditPostContentUploadInfo(TypedDict):
    url: ReadOnly[str]
    provider: ReadOnly[RedditThirdPartyUploadProvider]
    username: NotRequired[str]  # Whitelisted
    deleted: ReadOnly[NotRequired[Literal[True]]]


class _RedditPostMetadataBase(PostMetadataBase):
    service: ReadOnly[Literal["reddit"]]


class RedditDeletionCause(StrEnum):
    DELETED_BY_AUTODELETE = "autodelete"
    DELETED_IN_APP = "app"
    DELETED_ON_REDDIT = "deleted"
    REMOVED_ON_REDDIT = "removed"


class RedditSummarizedPostAnalytics(TypedDict):
    score: ReadOnly[int | Decimal]
    comment_count: ReadOnly[int | Decimal]
    last_refreshed: ReadOnly[str]
    times_refreshed: ReadOnly[int | Decimal]
    deleted: ReadOnly[bool]
    deletion_cause: ReadOnly[RedditDeletionCause | None]


class OptionalRedditSummarizedPostAnalytics(TypedDict, total=False):
    score: ReadOnly[int | Decimal]
    comment_count: ReadOnly[int | Decimal]
    last_refreshed: ReadOnly[str]
    times_refreshed: ReadOnly[int | Decimal]
    deleted: ReadOnly[bool]
    deletion_cause: ReadOnly[RedditDeletionCause | None]


# TODO: Allow canceling post autodeletion
class RedditAutoPostDeletionInfo(TypedDict):
    canceled: ReadOnly[bool]
    fire_date: ReadOnly[str]
    failed: ReadOnly[NotRequired[bool]]


class _CompletedPostBase(_RedditPostMetadataBase, CompletedPostMixin):
    analytics: ReadOnly[RedditSummarizedPostAnalytics]
    autodelete: ReadOnly[NotRequired[RedditAutoPostDeletionInfo]]
    upload: ReadOnly[RedditPostContentUploadInfo | None]


class _AttentionPostBase(_RedditPostMetadataBase, AttentionPostMixin):
    pass


class _ScheduledPostBase(_RedditPostMetadataBase, ScheduledPostMixin):
    pass


class _DraftPostBase(_RedditPostMetadataBase, DraftPostMixin):
    pass


class _UserEditableRedditPostFields(TypedDict):
    content: ReadOnly[_RedditPostContent]
    deletion_options: ReadOnly[RedditDeletionOptions | None]
    scheduled_date: ReadOnly[str]


class CompletedRedditPost(_CompletedPostBase, _UserEditableRedditPostFields):
    from_csv: ReadOnly[bool]


class FailedRedditPost(_AttentionPostBase, _UserEditableRedditPostFields):
    from_csv: ReadOnly[bool]


class ScheduledRedditPost(_ScheduledPostBase, _UserEditableRedditPostFields):
    from_csv: ReadOnly[bool]


class DraftRedditPost(_DraftPostBase, _UserEditableRedditPostFields):
    from_csv: ReadOnly[bool]


RedditPost = (
    CompletedRedditPost | ScheduledRedditPost | FailedRedditPost | DraftRedditPost
)


class RedditPostDeletionParameters(TypedDict):
    reddit_id: ReadOnly[str]
    karma_threshold: ReadOnly[int | None]
    account: ReadOnly[str]


class RedditPostDeletion(DeletionMetadataBase):
    deletion: ReadOnly[RedditPostDeletionParameters]
    service: ReadOnly[Literal["reddit"]]


class UserVisibleRedditPostBase(TypedDict):
    service: ReadOnly[Literal["reddit"]]
    id: ReadOnly[str]
    content: ReadOnly[UserVisibleRedditPostContent]
    date_created: ReadOnly[str]
    date_updated: ReadOnly[str]
    date_scheduled: ReadOnly[str]
    deletion_options: ReadOnly[RedditDeletionOptions | None]
    account: ReadOnly[str]
    # created_by: ReadOnly[str
    # last_updated_by: ReadOnly[str


class ScheduledUserVisibleRedditPost(UserVisibleRedditPostBase):
    status: ReadOnly[
        Literal[PostStatus.SCHEDULED, PostStatus.RESCHEDULED, PostStatus.PENDING]
    ]
    lifecycle: ReadOnly[Literal[LifecycleStatus.SCHEDULED]]


class DraftUserVisibleRedditPost(UserVisibleRedditPostBase):
    status: ReadOnly[Literal["draft"]]
    lifecycle: ReadOnly[Literal[LifecycleStatus.DRAFT]]


class CompletedUserVisibleRedditPost(UserVisibleRedditPostBase):
    date_posted: ReadOnly[str]
    lifecycle: ReadOnly[Literal[LifecycleStatus.COMPLETED]]
    status: ReadOnly[Literal[PostStatus.COMPLETED]]
    link: ReadOnly[str]
    caveats: ReadOnly[list[str]]
    score: ReadOnly[int | Decimal]
    comments: ReadOnly[int | Decimal]
    last_refreshed: ReadOnly[str]
    deleted: ReadOnly[bool]
    deletion_cause: ReadOnly[RedditDeletionCause | None]
    upload: ReadOnly[RedditPostContentUploadInfo | None]


class FailedUserVisibleRedditPost(UserVisibleRedditPostBase):
    lifecycle: ReadOnly[Literal[LifecycleStatus.ATTENTION]]
    status: ReadOnly[Literal[PostStatus.CANCELED, PostStatus.FAILED]]
    date_attempted: ReadOnly[str]
    failure_codes: ReadOnly[list[str]]


UserVisibleRedditPost = (
    ScheduledUserVisibleRedditPost
    | DraftUserVisibleRedditPost
    | CompletedUserVisibleRedditPost
    | FailedUserVisibleRedditPost
)


RedditPostCaveats = Literal[
    "missing_flair",
    "comment_failed",
    "oc_failed",
    "analytics_failed",
    "deletion_schedule_failed",
]


class _RedditInnerPostAnalytics(TypedDict):
    account: ReadOnly[str]
    subreddit: ReadOnly[str]
    post_title: ReadOnly[str]
    score: ReadOnly[int | Decimal]
    comment_count: ReadOnly[int | Decimal]
    reddit_id: ReadOnly[str]
    deletion_cause: ReadOnly[RedditDeletionCause | None]
    url: ReadOnly[str]


class RedditInnerMutablePostAnalytics(TypedDict, total=False):
    score: ReadOnly[int | Decimal]
    comment_count: ReadOnly[int | Decimal]
    deletion_cause: ReadOnly[RedditDeletionCause | None]


class RedditPostAnalytics(AnalyticsMetadataBase):
    service: ReadOnly[Literal["reddit"]]
    analytics: ReadOnly[_RedditInnerPostAnalytics]


RedditRowTypes = RedditPostAnalytics | RedditPost | RedditPostDeletion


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
