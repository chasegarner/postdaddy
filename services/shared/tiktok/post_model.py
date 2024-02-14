from decimal import Decimal
from typing import Literal, TypedDict

from shared.post_model import (
    AttentionPostMixin,
    CompletedPostMixin,
    DraftPostMixin,
    PostMetadataBase,
    ScheduledPostMixin,
)

TikTokPrivacyLevel = Literal[
    "PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"
]


class _TikTokPostMetadataBase(PostMetadataBase):
    service: Literal["tiktok"]


class _TikTokDraftPostMetadata(_TikTokPostMetadataBase, DraftPostMixin):
    pass


class _TikTokScheduledPostMetadata(_TikTokPostMetadataBase, ScheduledPostMixin):
    pass


class _TikTokCompletedPostMetadata(_TikTokPostMetadataBase, CompletedPostMixin):
    pass


class _TikTokAttentionPostMetadata(_TikTokPostMetadataBase, AttentionPostMixin):
    pass


class _TikTokPostContent(TypedDict):
    privacy_level: TikTokPrivacyLevel
    caption: str
    disable_duet: bool
    disable_stitch: bool
    disable_comment: bool
    video_cover_timestamp_ms: int | Decimal
    brand_content_toggle: bool
    brand_organic_toggle: bool


class _TikTokUserEditablePostFields(TypedDict):
    scheduled_date: str
    content: _TikTokPostContent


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
