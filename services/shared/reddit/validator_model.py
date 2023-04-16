from enum import Enum
from typing import Literal, TypedDict


class SubredditErrorCode(str, Enum):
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
    title_blacklist: list[str]
    title_required_words: list[str]
    title_min_length: int | None
    title_max_length: int | None
    title_regex_requirements: list[str]
    text_enabled: bool
    text_body_mode: Literal["required", "optional", "title_only"]
    text_body_blacklist: list[str]
    text_body_required_words: list[str]
    text_body_min_length: int | None
    text_body_max_length: int | None
    text_regex_requirements: list[str]
    links_enabled: bool
    link_blacklist: list[str]
    link_whitelist: list[str]
    images_enabled: bool  # TODO (Post-Launch): Validate this field
    original_content_enabled: bool
    original_content_required: bool
    flair_enabled: bool
    flair_required: bool  # TODO (Post-Launch): Validate this field
    spoilers_enabled: bool


class _SubredditAttributes(TypedDict):
    display_name: str
    nsfw: bool
    title: str
    description: str
    icon_url: str
    subscriber_count: int
    created_date: str


class _AccessibleSubredditMetadata(TypedDict):
    rules: SubredditSpecificRules
    code: None
    attributes: _SubredditAttributes


class _InaccessibleSubredditAttributes(TypedDict):
    display_name: Literal[""]
    nsfw: Literal[False]
    title: Literal[""]
    description: Literal[""]
    icon_url: Literal[""]
    subscriber_count: Literal[0]
    created_date: str


class _InaccessibleSubredditMetadata(TypedDict):
    rules: None
    code: SubredditErrorCode
    attributes: _InaccessibleSubredditAttributes


SubredditMetadata = _AccessibleSubredditMetadata | _InaccessibleSubredditMetadata


# TODO: This doesn't seem to include things like "Allow multiple images per post"

# TODO: Periodically poll this response and look for new attributes
# vars(instanceof praw.Subreddit)
class AboutSubreddit(TypedDict):
    accept_followers: bool
    accounts_active: int
    accounts_active_is_fuzzed: bool
    active_user_count: int
    advertiser_category: str
    all_original_content: bool
    allow_chat_post_creation: bool
    allow_discovery: bool
    allow_galleries: bool
    allow_images: bool
    allow_polls: bool
    allow_prediction_contributors: bool
    allow_predictions: bool
    allow_predictions_tournament: bool
    allow_talks: bool
    allow_videogifs: bool
    allow_videos: bool
    banner_background_color: str
    banner_background_image: str
    banner_img: str
    banner_size: None
    can_assign_link_flair: bool
    can_assign_user_flair: bool
    collapse_deleted_comments: bool
    comment_score_hide_mins: int
    community_icon: str
    community_reviewed: bool
    created: float
    created_utc: float
    description: str
    description_html: None
    disable_contributor_requests: bool
    display_name: str
    display_name_prefixed: str
    emojis_custom_size: None
    emojis_enabled: bool
    free_form_reports: bool
    has_menu_widget: bool
    header_img: None
    header_size: None
    header_title: str
    hide_ads: bool
    icon_img: str
    icon_size: None
    id: str
    is_chat_post_feature_enabled: bool
    is_crosspostable_subreddit: bool
    is_enrolled_in_new_modmail: None
    key_color: str
    lang: str
    link_flair_enabled: bool
    link_flair_position: str
    mobile_banner_image: str
    name: str
    notification_level: None
    original_content_tag_enabled: bool
    over18: bool
    prediction_leaderboard_entry_type: str
    primary_color: str
    public_description: str
    public_description_html: str
    public_traffic: bool
    quarantine: bool
    restrict_commenting: bool
    restrict_posting: bool
    should_archive_posts: bool
    show_media: bool
    show_media_preview: bool
    spoilers_enabled: bool
    submission_type: Literal["any", "self", "link"]
    submit_link_label: str
    submit_text: str
    submit_text_html: None
    submit_text_label: str
    subreddit_type: Literal["private", "public", "restricted", "user"]
    subscribers: int
    suggested_comment_sort: None
    title: str
    url: str
    user_can_flair_in_sr: None
    user_flair_background_color: None
    user_flair_css_class: None
    user_flair_enabled_in_sr: bool
    user_flair_position: str
    user_flair_richtext: list[str]
    user_flair_template_id: None
    user_flair_text: None
    user_flair_text_color: None
    user_flair_type: str
    user_has_favorited: bool
    user_is_banned: bool
    user_is_contributor: bool
    user_is_moderator: bool
    user_is_muted: bool
    user_is_subscriber: bool
    user_sr_flair_enabled: bool
    user_sr_theme_enabled: bool
    whitelist_status: None
    wiki_enabled: None
    wls: None


class PostRequirements(TypedDict):
    body_blacklisted_strings: list[str]
    body_regexes: list[str]
    body_required_strings: list[str]
    body_restriction_policy: Literal["none", "notAllowed", "required"]
    body_text_max_length: int | None
    body_text_min_length: int | None
    domain_blacklist: list[str]
    domain_whitelist: list[str]
    gallery_captions_requirement: Literal["none"]
    gallery_max_items: int | None
    gallery_min_items: int | None
    gallery_urls_requirement: Literal["none"]
    guidelines_display_policy: None
    guidelines_text: str | None
    is_flair_required: bool
    link_repost_age: int | None
    link_restriction_policy: Literal["none", "blacklist", "whitelist"]
    title_blacklisted_strings: list[str]
    title_regexes: list[str]
    title_required_strings: list[str]
    title_text_max_length: int | None
    title_text_min_length: int | None
