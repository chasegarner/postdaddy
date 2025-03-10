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
    body: str
    account: NotRequired[str]


class _CreateRedditPostRequestContent(TypedDict):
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


class CreateRedditPostRequest(TypedDict):
    account: str
    # To handle 1) best time replacements, 2) CSV post timezone is adjusted
    # to client's current timezone when post moves from staged to imported
    scheduled_date: str
    content: _CreateRedditPostRequestContent
    deletion_options: RedditDeletionOptions | None
    bypass_warnings: NotRequired[bool]
    guardrails: NotRequired[bool]


class _PostEmbededMediaFileInfo(TypedDict):
    file_id: ReadOnly[str]
    transforms: ReadOnly[str | None]
    file_type: ReadOnly[ContentType]
    mime_type: ReadOnly[str]


class _MediaFileInfoForUiDisplay(TypedDict):
    file_id: str
    url: str
    file_type: ContentType
    mime_type: str
    classification: ContentClassification


class AllValidationMediaFileInfo(TypedDict):
    embeded: ReadOnly[_PostEmbededMediaFileInfo]
    display: ReadOnly[_MediaFileInfoForUiDisplay]


class ComputedRedditPostRequestInfoForScheduler(TypedDict):
    subreddit_display_name: ReadOnly[str]
    subreddit_media_destination: ReadOnly[RedditMediaUploadDestination | None]
    flair: NotRequired[UserVisibleLinkFlair]  # Whitelisted (for normalization)
    media_file_info: NotRequired[_PostEmbededMediaFileInfo]  # Whitelisted


class UserVisibleComputedRedditPostRequestInfo(TypedDict):
    subreddit_display_name: str
    flair: NotRequired[UserVisibleLinkFlair]
    media_file_info: NotRequired[_MediaFileInfoForUiDisplay]
    computed_time: NotRequired[Literal[True]]
    loading_time: NotRequired[Literal[True]]


class AllComputedRedditPostRequestInfo(TypedDict):
    subreddit_display_name: ReadOnly[str]
    subreddit_media_destination: ReadOnly[RedditMediaUploadDestination | None]
    flair: NotRequired[UserVisibleLinkFlair]  # Whitelisted
    media_file_info: NotRequired[AllValidationMediaFileInfo]  # Whitelisted
    computed_time: NotRequired[Literal[True]]  # Whitelisted
    loading_time: NotRequired[Literal[True]]  # Whitelisted


class CsvCreateRedditPostRequest(CreateRedditPostRequest):
    csv_index: int | Decimal
    errors: dict[str, list[str]] | None
    edited_after_upload: bool
    marked_as_scheduled: bool
    marked_as_deleted: bool
    use_best_time: bool


class CsvValidatedRedditPostStub(TypedDict):
    data: ReadOnly[CsvCreateRedditPostRequest]
    display: ReadOnly[ComputedRedditPostRequestInfoForScheduler | None]


class DisplayCsvValidatedRedditPostStub(TypedDict):
    data: CsvCreateRedditPostRequest
    display: UserVisibleComputedRedditPostRequestInfo | None


class AllCsvValidatedRedditPostStub(TypedDict):
    data: ReadOnly[CsvCreateRedditPostRequest]
    display: ReadOnly[AllComputedRedditPostRequestInfo | None]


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
    type: ReadOnly[Literal["media"]]
    info: ReadOnly[_PostEmbededMediaFileInfo]


class _DisplayMediaContent(TypedDict):
    type: Literal["media"]
    info: _MediaFileInfoForUiDisplay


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
    body: DisplayRedditPostContent
    comments: list[Comment]


RedditThirdPartyUploadProvider = Literal["imgur", "redgifs", "imgvault"]


class RedditPostContentUploadInfo(TypedDict):
    url: str
    provider: RedditThirdPartyUploadProvider
    username: NotRequired[str]
    deleted: NotRequired[Literal[True]]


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
    service: Literal["reddit"]
    id: str
    content: UserVisibleRedditPostContent
    date_created: str
    date_updated: str
    date_scheduled: str
    deletion_options: RedditDeletionOptions | None
    account: str
    # created_by: str
    # last_updated_by: str


class ScheduledUserVisibleRedditPost(UserVisibleRedditPostBase):
    status: Literal[PostStatus.SCHEDULED, PostStatus.RESCHEDULED, PostStatus.PENDING]
    lifecycle: Literal[LifecycleStatus.SCHEDULED]


class DraftUserVisibleRedditPost(UserVisibleRedditPostBase):
    status: Literal["draft"]
    lifecycle: Literal[LifecycleStatus.DRAFT]


class CompletedUserVisibleRedditPost(UserVisibleRedditPostBase):
    date_posted: str
    lifecycle: Literal[LifecycleStatus.COMPLETED]
    status: Literal[PostStatus.COMPLETED]
    link: str
    caveats: list[str]
    score: int | Decimal
    comments: int | Decimal
    last_refreshed: str
    deleted: bool
    deletion_cause: RedditDeletionCause | None
    upload: RedditPostContentUploadInfo | None


class FailedUserVisibleRedditPost(UserVisibleRedditPostBase):
    lifecycle: Literal[LifecycleStatus.ATTENTION]
    status: Literal[PostStatus.CANCELED, PostStatus.FAILED]
    date_attempted: str
    failure_codes: list[str]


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
