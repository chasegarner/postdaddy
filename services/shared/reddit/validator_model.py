from enum import StrEnum
from typing import Literal, ReadOnly, TypedDict


class SubredditErrorCode(StrEnum):
    BANNED = "banned"
    PRIVATE = "private"
    QUARANTINED = "quarantined"
    NO_EXIST = "no_exist"
    USER = "user"
    REDDIT_ERROR = "reddit_error"
    OTHER = "other"


# @Enum
# class CantPostReasons:
#     SUBREDDIT_PRIVATE = "SUBREDDIT_PRIVATE"
#     SUBREDDIT_USER = "SUBREDDIT_USER"
#     BANNED_FROM_SUBREDDIT
#     SUSPENDED_FROM_SUBREDDIT
#     SUBREDDIT_QUARANTINED
#     CONTENT_REQUIREMENTS_NOT_MET
#     KARMA_LIMIT_NOT_MET
#     SHADOWBANNED # https://github.com/skeeto/am-i-shadowbanned/blob/master/shadowbanned.js


class SubredditSpecificRules(TypedDict):
    title_blacklist: ReadOnly[list[str]]
    title_required_words: ReadOnly[list[str]]
    title_min_length: ReadOnly[int | None]
    title_max_length: ReadOnly[int | None]
    title_regex_requirements: ReadOnly[list[str]]
    text_enabled: ReadOnly[bool]
    text_body_mode: ReadOnly[Literal["required", "optional", "title_only"]]
    text_body_blacklist: ReadOnly[list[str]]
    text_body_required_words: ReadOnly[list[str]]
    text_body_min_length: ReadOnly[int | None]
    text_body_max_length: ReadOnly[int | None]
    text_regex_requirements: ReadOnly[list[str]]
    links_enabled: ReadOnly[bool]
    link_blacklist: ReadOnly[list[str]]
    link_whitelist: ReadOnly[list[str]]
    images_enabled: ReadOnly[bool]
    gifs_enabled: ReadOnly[bool]
    videos_enabled: ReadOnly[bool]
    original_content_enabled: ReadOnly[bool]
    original_content_required: ReadOnly[bool]
    flair_enabled: ReadOnly[bool]
    flair_required: ReadOnly[bool]
    spoilers_enabled: ReadOnly[bool]
    nsfw: ReadOnly[bool]


class SubredditAttributes(TypedDict):
    display_name: ReadOnly[str]
    nsfw: ReadOnly[bool]
    title: ReadOnly[str]
    description: ReadOnly[str]
    icon_url: ReadOnly[str]
    subscriber_count: ReadOnly[int]
    created_date: ReadOnly[str]


class _AccessibleSubredditMetadata(TypedDict):
    rules: ReadOnly[SubredditSpecificRules]
    code: ReadOnly[None]
    attributes: ReadOnly[SubredditAttributes]


class _InaccessibleSubredditMetadata(TypedDict):
    rules: ReadOnly[None]
    code: ReadOnly[SubredditErrorCode]
    attributes: ReadOnly[None]


class _InaccessibleSubredditRules(TypedDict):
    rules: ReadOnly[None]
    code: ReadOnly[Literal[SubredditErrorCode.REDDIT_ERROR]]
    attributes: ReadOnly[SubredditAttributes]


SubredditMetadata = (
    _AccessibleSubredditMetadata
    | _InaccessibleSubredditMetadata
    | _InaccessibleSubredditRules
)


# TODO: This doesn't seem to include things like "Allow multiple images per post"


# TODO: Periodically poll this response and look for new attributes
# vars(instanceof praw.Subreddit)
class AboutSubreddit(TypedDict):
    accept_followers: ReadOnly[bool]
    accounts_active: ReadOnly[int]
    accounts_active_is_fuzzed: ReadOnly[bool]
    active_user_count: ReadOnly[int]
    advertiser_category: ReadOnly[str]
    all_original_content: ReadOnly[bool]
    allow_chat_post_creation: ReadOnly[bool]
    allow_discovery: ReadOnly[bool]
    allow_galleries: ReadOnly[bool]
    allow_images: ReadOnly[bool]
    allow_polls: ReadOnly[bool]
    allow_prediction_contributors: ReadOnly[bool]
    allow_predictions: ReadOnly[bool]
    allow_predictions_tournament: ReadOnly[bool]
    allow_talks: ReadOnly[bool]
    allow_videogifs: ReadOnly[bool]
    allow_videos: ReadOnly[bool]
    banner_background_color: ReadOnly[str]
    banner_background_image: ReadOnly[str]
    banner_img: ReadOnly[str]
    banner_size: ReadOnly[None]
    can_assign_link_flair: ReadOnly[bool]
    can_assign_user_flair: ReadOnly[bool]
    collapse_deleted_comments: ReadOnly[bool]
    comment_score_hide_mins: ReadOnly[int]
    community_icon: ReadOnly[str]
    community_reviewed: ReadOnly[bool]
    created: ReadOnly[float]
    created_utc: ReadOnly[float]
    description: ReadOnly[str]
    description_html: ReadOnly[None]
    disable_contributor_requests: ReadOnly[bool]
    display_name: ReadOnly[str]
    display_name_prefixed: ReadOnly[str]
    emojis_custom_size: ReadOnly[None]
    emojis_enabled: ReadOnly[bool]
    free_form_reports: ReadOnly[bool]
    has_menu_widget: ReadOnly[bool]
    header_img: ReadOnly[None]
    header_size: ReadOnly[None]
    header_title: ReadOnly[str]
    hide_ads: ReadOnly[bool]
    icon_img: ReadOnly[str]
    icon_size: ReadOnly[None]
    id: ReadOnly[str]
    is_chat_post_feature_enabled: ReadOnly[bool]
    is_crosspostable_subreddit: ReadOnly[bool]
    is_enrolled_in_new_modmail: ReadOnly[None]
    key_color: ReadOnly[str]
    lang: ReadOnly[str]
    link_flair_enabled: ReadOnly[bool]
    link_flair_position: ReadOnly[str]
    mobile_banner_image: ReadOnly[str]
    name: ReadOnly[str]
    notification_level: ReadOnly[None]
    original_content_tag_enabled: ReadOnly[bool]
    over18: ReadOnly[bool]
    prediction_leaderboard_entry_type: ReadOnly[str]
    primary_color: ReadOnly[str]
    public_description: ReadOnly[str]
    public_description_html: ReadOnly[str]
    public_traffic: ReadOnly[bool]
    quarantine: ReadOnly[bool]
    restrict_commenting: ReadOnly[bool]
    restrict_posting: ReadOnly[bool]
    should_archive_posts: ReadOnly[bool]
    show_media: ReadOnly[bool]
    show_media_preview: ReadOnly[bool]
    spoilers_enabled: ReadOnly[bool]
    submission_type: ReadOnly[Literal["any", "self", "link"]]
    submit_link_label: ReadOnly[str]
    submit_text: ReadOnly[str]
    submit_text_html: ReadOnly[None]
    submit_text_label: ReadOnly[str]
    subreddit_type: ReadOnly[Literal["private", "public", "restricted", "user"]]
    subscribers: ReadOnly[int]
    suggested_comment_sort: ReadOnly[None]
    title: ReadOnly[str]
    url: ReadOnly[str]
    user_can_flair_in_sr: ReadOnly[None]
    user_flair_background_color: ReadOnly[None]
    user_flair_css_class: ReadOnly[None]
    user_flair_enabled_in_sr: ReadOnly[bool]
    user_flair_position: ReadOnly[str]
    user_flair_richtext: ReadOnly[list[str]]
    user_flair_template_id: ReadOnly[None]
    user_flair_text: ReadOnly[None]
    user_flair_text_color: ReadOnly[None]
    user_flair_type: ReadOnly[str]
    user_has_favorited: ReadOnly[bool]
    user_is_banned: ReadOnly[bool]
    user_is_contributor: ReadOnly[bool]
    user_is_moderator: ReadOnly[bool]
    user_is_muted: ReadOnly[bool]
    user_is_subscriber: ReadOnly[bool]
    user_sr_flair_enabled: ReadOnly[bool]
    user_sr_theme_enabled: ReadOnly[bool]
    whitelist_status: ReadOnly[None]
    wiki_enabled: ReadOnly[None]
    wls: ReadOnly[None]


class SubredditContentRules(TypedDict):
    nsfw: ReadOnly[bool]
    allows_images: ReadOnly[bool]
    allow_videos: ReadOnly[bool]
    allows_gifs: ReadOnly[bool]
