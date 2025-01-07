from decimal import Decimal
from typing import Literal, ReadOnly, TypedDict

from shared.post_model import (
    AttentionPostMixin,
    CompletedPostMixin,
    DraftPostMixin,
    LifecycleStatus,
    PostMetadataBase,
    PostStatus,
    ScheduledPostMixin,
)

TikTokPrivacyLevel = Literal[
    "PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"
]


class _TikTokPostMetadataBase(PostMetadataBase):
    service: ReadOnly[Literal["tiktok"]]


class _TikTokDraftPostMetadata(_TikTokPostMetadataBase, DraftPostMixin):
    pass


class _TikTokScheduledPostMetadata(_TikTokPostMetadataBase, ScheduledPostMixin):
    pass


class _TikTokCompletedPostMetadata(_TikTokPostMetadataBase, CompletedPostMixin):
    pass


class _TikTokAttentionPostMetadata(_TikTokPostMetadataBase, AttentionPostMixin):
    pass


class _TikTokPostContent(TypedDict):
    privacy_level: ReadOnly[TikTokPrivacyLevel]
    caption: ReadOnly[str]
    disable_duet: ReadOnly[bool]
    disable_stitch: ReadOnly[bool]
    disable_comment: ReadOnly[bool]
    video_cover_timestamp_ms: ReadOnly[int | Decimal]
    brand_content_toggle: ReadOnly[bool]
    brand_organic_toggle: ReadOnly[bool]


class _TikTokUserEditablePostFields(TypedDict):
    scheduled_date: ReadOnly[str]
    content: ReadOnly[_TikTokPostContent]


class TikTokDraftPost(_TikTokDraftPostMetadata, _TikTokUserEditablePostFields):
    pass


class TikTokScheduledPost(_TikTokScheduledPostMetadata, _TikTokUserEditablePostFields):
    pass


class TikTokCompletedPost(_TikTokCompletedPostMetadata, _TikTokUserEditablePostFields):
    pass


class TikTokAttentionPost(_TikTokAttentionPostMetadata, _TikTokUserEditablePostFields):
    pass


TikTokPost = (
    TikTokDraftPost | TikTokScheduledPost | TikTokCompletedPost | TikTokAttentionPost
)


class _TikTokUserVisiblePostContent(TypedDict):
    title: ReadOnly[str]


class _TikTokUserVisiblePostBase(TypedDict):
    service: ReadOnly[Literal["tiktok"]]
    id: ReadOnly[str]
    content: ReadOnly[_TikTokUserVisiblePostContent]
    date_created: ReadOnly[str]
    date_updated: ReadOnly[str]
    date_scheduled: ReadOnly[str]
    account: ReadOnly[str]
    # created_by: ReadOnly[str]
    # last_updated_by: ReadOnly[str]


class _TikTokUserVisibleScheduledPost(_TikTokUserVisiblePostBase):
    status: ReadOnly[
        Literal[PostStatus.SCHEDULED, PostStatus.RESCHEDULED, PostStatus.PENDING]
    ]
    lifecycle: ReadOnly[Literal[LifecycleStatus.SCHEDULED]]


class _TikTokUserVisibleDraftPost(_TikTokUserVisiblePostBase):
    status: ReadOnly[Literal["draft"]]
    lifecycle: ReadOnly[Literal[LifecycleStatus.DRAFT]]


class _TikTokUserVisibleCompletedPost(_TikTokUserVisiblePostBase):
    date_posted: ReadOnly[str]
    lifecycle: ReadOnly[Literal[LifecycleStatus.COMPLETED]]
    status: ReadOnly[Literal[PostStatus.COMPLETED]]
    link: ReadOnly[str]
    caveats: ReadOnly[list[str]]
    likes: ReadOnly[int | Decimal]
    comments: ReadOnly[int | Decimal]
    last_refreshed: ReadOnly[str]


class _TikTokUserVisibleAttentionPost(_TikTokUserVisiblePostBase):
    lifecycle: ReadOnly[Literal[LifecycleStatus.ATTENTION]]
    status: ReadOnly[Literal[PostStatus.CANCELED, PostStatus.FAILED]]
    date_attempted: ReadOnly[str]
    failure_codes: ReadOnly[list[str]]


TikTokUserVisiblePost = (
    _TikTokUserVisibleScheduledPost
    | _TikTokUserVisibleDraftPost
    | _TikTokUserVisibleCompletedPost
    | _TikTokUserVisibleAttentionPost
)


TikTokRowTypes = TikTokPost
