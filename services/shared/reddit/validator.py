from dataclasses import dataclass
from enum import Enum
import re
from typing import Literal, Optional, TypedDict, Union, cast

from praw import models as praw_models
from prawcore import exceptions as pc_exceptions

from shared.error import InvalidInputError, ValidationError
from shared.model import UserEditableFieldsDynamoStandalonePost
from shared.reddit.accessor import get_praw
from shared.reddit.authorization import RedditSecret


class SubredditErrorCode(str, Enum):
    BANNED = "banned"
    PRIVATE = "private"
    NOEXIST = "noexist"
    USER = "user"


class SubredditAccessError(TypedDict):
    reason: SubredditErrorCode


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


class _SubredditSpecificRules(TypedDict):
    display_name: str
    title_blacklist: list[str]
    title_required_words: list[str]
    title_min_length: Optional[int]
    title_max_length: Optional[int]
    title_regex_requirements: list[str]
    text_enabled: bool
    text_body_mode: Literal["required", "optional", "title_only"]
    text_body_blacklist: list[str]
    text_body_required_words: list[str]
    text_body_min_length: Optional[int]
    text_body_max_length: Optional[int]
    text_regex_requirements: list[str]
    links_enabled: bool
    link_blacklist: list[str]
    link_whitelist: list[str]
    images_enabled: bool  # TODO
    original_content_enabled: bool
    original_content_required: bool
    flair_enabled: bool
    flair_required: bool  # TODO
    spoilers_enabled: bool


class _UserSubredditRules(TypedDict):
    can_post: bool
    reason: Optional[str]


class ClientSideValidationRules(TypedDict):
    subreddit: _SubredditSpecificRules
    user: Optional[_UserSubredditRules]


# TODO: This doesn't seem to include things like "Allow multiple images per post"

# TODO: Periodically poll this response and look for new attributes
# vars(instanceof praw.Subreddit)
class SubredditInfo(TypedDict):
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
    body_text_max_length: Optional[int]
    body_text_min_length: Optional[int]
    domain_blacklist: list[str]
    domain_whitelist: list[str]
    gallery_captions_requirement: Literal["none"]
    gallery_max_items: Optional[int]
    gallery_min_items: Optional[int]
    gallery_urls_requirement: Literal["none"]
    guidelines_display_policy: None
    guidelines_text: Optional[str]
    is_flair_required: bool
    link_repost_age: Optional[int]
    link_restriction_policy: Literal["none", "blacklist", "whitelist"]
    title_blacklisted_strings: list[str]
    title_regexes: list[str]
    title_required_strings: list[str]
    title_text_max_length: Optional[int]
    title_text_min_length: Optional[int]


@dataclass
class PostErrors:
    subreddit_name: str
    errors: dict[str, list[str]]


class ContentValidator:
    def __init__(self, reddit_secret: RedditSecret, user_refresh_token: str):
        self._reddit_client = get_praw(reddit_secret, user_refresh_token)

    # def validate_content(self, post_contents, subreddit: str):
    #     # TODO: If user is moderator, restrictions may not apply
    #     subreddit_handle: praw_models.Subreddit = self._reddit_client.subreddit(subreddit)
    #     subreddit_handle.post_requirements()

    def validate_post(self, post: UserEditableFieldsDynamoStandalonePost):
        errors = self.get_post_errors(post)
        if errors.errors:
            raise ValidationError(errors.errors)

    def get_post_errors(self, post: UserEditableFieldsDynamoStandalonePost):
        subreddit_name = post["contents"]["subreddit"]
        rules = self.provide_rules(subreddit_name, post["account"])
        if "reason" in rules:
            rules = cast(SubredditAccessError, rules)
            return PostErrors(subreddit_name, {"subreddit": [rules["reason"].title()]})

        subreddit_rules = rules["subreddit"]

        return PostErrors(
            rules["subreddit"]["display_name"],
            self._validate_post(post, subreddit_name, subreddit_rules),
        )

    def _validate_post(
        self,
        post: UserEditableFieldsDynamoStandalonePost,
        subreddit_name: str,
        subreddit_rules: _SubredditSpecificRules,
    ):
        errors: dict[str, list[str]] = {}
        title_errors = list(
            _validate_title(post["contents"]["title"], subreddit_name, subreddit_rules)
        )

        if title_errors:
            errors["title"] = title_errors

        if text_content := post["contents"]["content"]:
            text_errors = list(
                _validate_text(text_content, subreddit_name, subreddit_rules)
            )
            if text_errors:
                errors["content"] = text_errors

        if link := post["contents"]["link"]:
            link_errors = list(_validate_link(link, subreddit_name, subreddit_rules))
            if link_errors:
                errors["link"] = link_errors

        return {**_validate_metadata(post, subreddit_name, subreddit_rules), **errors}

    def provide_rules(
        self, subreddit_name: str, username: Optional[str]
    ) -> Union[ClientSideValidationRules, SubredditAccessError]:
        subreddit: praw_models.Subreddit = self._reddit_client.subreddit(subreddit_name)

        error = self._check_access_permissions(subreddit, username)
        if error:
            return error

        requirements = cast(PostRequirements, subreddit.post_requirements())
        info = cast(SubredditInfo, vars(subreddit))

        rules: ClientSideValidationRules = {
            "subreddit": {
                "display_name": subreddit.display_name,
                "title_blacklist": requirements["title_blacklisted_strings"],
                "title_required_words": requirements["title_required_strings"],
                "title_min_length": requirements["title_text_min_length"],
                "title_max_length": requirements["body_text_max_length"],
                "title_regex_requirements": requirements["title_regexes"],
                "text_enabled": info["submission_type"] != "link",
                "text_body_mode": _get_text_body_mode(
                    requirements["body_restriction_policy"]
                ),
                "text_body_blacklist": requirements["body_blacklisted_strings"],
                "text_body_required_words": requirements["body_required_strings"],
                "text_body_min_length": requirements["body_text_min_length"],
                "text_body_max_length": requirements["body_text_max_length"],
                "text_regex_requirements": requirements["body_regexes"],
                "links_enabled": info["submission_type"] != "self",
                "link_blacklist": requirements["domain_blacklist"],
                "link_whitelist": requirements["domain_whitelist"],
                "images_enabled": info["allow_images"],
                "original_content_enabled": info["original_content_tag_enabled"],
                "original_content_required": info["all_original_content"],
                "flair_enabled": info["can_assign_link_flair"],
                "flair_required": requirements["is_flair_required"],
                "spoilers_enabled": info["spoilers_enabled"],
            },
            "user": None,
        }
        if username:
            rules["user"] = {"can_post": True, "reason": None}
        return rules

    def _check_access_permissions(
        self, subreddit: praw_models.Subreddit, username: Optional[str]
    ) -> Optional[SubredditAccessError]:
        if len(subreddit.display_name) < 3:
            raise InvalidInputError("Invalid subreddit name")

        try:
            subreddit.subreddit_type
        except pc_exceptions.Redirect:
            return {"reason": SubredditErrorCode.NOEXIST}
        except pc_exceptions.Forbidden:
            return {"reason": SubredditErrorCode.PRIVATE}
        except pc_exceptions.NotFound:
            return {"reason": SubredditErrorCode.BANNED}
        except ValueError:
            raise InvalidInputError("Invalid subreddit name")

        if username and subreddit.display_name.startswith("u_"):
            if subreddit.display_name != f"u_{username}":
                return {"reason": SubredditErrorCode.USER}


def _get_text_body_mode(original: Literal["none", "notAllowed", "required"]):
    if original == "notAllowed":
        return "title_only"
    elif original == "required":
        return "required"
    return "optional"


def _validate_title(title: str, subreddit_name: str, rules: _SubredditSpecificRules):
    title_min_length = rules.get("title_min_length") or 2
    if len(title) < title_min_length:
        yield f"Title is too short for subreddit r/{subreddit_name}; minimum length is {title_min_length}"

    title_max_length = rules.get("title_max_length") or 300
    if len(title) > title_max_length:
        yield f"Title is too long for subreddit r/{subreddit_name}; maximum length is {title_max_length}"

    if not _contains_none(title, rules["title_blacklist"]):
        yield f"Title contains a disallowed word for the subreddit r/{subreddit_name}"

    if not _contains_all(title, rules["title_required_words"]):
        yield f"Title is missing a required word for the subreddit r/{subreddit_name}"

    if not _matches_all_regexes(title, rules["title_regex_requirements"]):
        yield f"Title does not meet requirements for subreddit r/{subreddit_name}; must match regular expressions"


def _validate_text(text: str, subreddit_name: str, rules: _SubredditSpecificRules):
    if not rules["text_enabled"]:
        yield f"Subreddit r/{subreddit_name} does not allow text submissions"

    if rules["text_body_mode"] == "required" and text.strip() == "":
        yield f"Subreddit r/{subreddit_name} requires body text"

    if rules["text_body_mode"] == "title_only" and text.strip() != "":
        yield f"Subreddit r/{subreddit_name} does not allow body text in submissions"

    body_min_length = rules.get("text_body_min_length") or 0
    if len(text) < body_min_length:
        yield f"Content body is too short for subreddit r/{subreddit_name}; minimum length is {body_min_length}"

    body_max_length = rules.get("text_body_max_length") or 40_000
    if len(text) > body_max_length:
        yield f"Content body is too long for subreddit r/{subreddit_name}; maximum length is {body_max_length}"

    if not _contains_none(text, rules["text_body_blacklist"]):
        yield f"Content body contains a disallowed word for the subreddit r/{subreddit_name}"

    if not _contains_all(text, rules["text_body_required_words"]):
        yield f"Content body is missing a required word for the subreddit r/{subreddit_name}"

    if not _matches_all_regexes(text, rules["text_regex_requirements"]):
        yield f"Content body does not meet requirements for subreddit r/{subreddit_name}; must match regular expressions"


def _validate_link(link: str, subreddit_name: str, rules: _SubredditSpecificRules):
    if not rules["links_enabled"]:
        yield f"Subreddit r/{subreddit_name} does not allow link submissions"

    cleaned_link = _transform_url(link)

    if rules["link_whitelist"] and cleaned_link not in rules["link_whitelist"]:
        is_on_whitelist = any(
            cleaned_link == link or cleaned_link.endswith(f".{link}")
            for link in rules["link_whitelist"]
        )
        if not is_on_whitelist:
            yield f"Link is not a whitelisted domain for subreddit r/{subreddit_name}"

    is_on_blacklist = any(
        cleaned_link == link or cleaned_link.endswith(f".{link}")
        for link in rules["link_blacklist"]
    )
    if is_on_blacklist:
        yield f"Link is a blacklisted domain for subreddit r/{subreddit_name}"


def _validate_metadata(
    post: UserEditableFieldsDynamoStandalonePost,
    subreddit_name: str,
    rules: _SubredditSpecificRules,
):
    errors: dict[str, list[str]] = {}
    if not rules["original_content_enabled"] and post["contents"]["original_content"]:
        errors["oc"] = [
            f"Cannot use the original content flag in subreddit r/{subreddit_name}"
        ]
    if rules["original_content_required"] and not post["contents"]["original_content"]:
        errors["oc"] = [
            f"Must use the original content flag in subreddit r/{subreddit_name}"
        ]
    if not rules["flair_enabled"] and post["contents"]["flair"]:
        errors["flair"] = [
            f"User-selected flair is not allowed in subreddit r/{subreddit_name}"
        ]
    if not rules["spoilers_enabled"] and post["contents"]["spoilers"]:
        errors["spoiler"] = [
            f"Spoilers flag is not allowed in subreddit r/{subreddit_name}"
        ]
    return errors


def _matches_all_regexes(test_string: str, regex_patterns: list[str]):
    return all([re.match(pattern, test_string) for pattern in regex_patterns])


def _contains_all(test_string: str, words: list[str]):
    return all([_test_re_word_in(test_string, word) for word in words])


def _contains_none(test_string: str, words: list[str]):
    return all([_test_re_word_in(test_string, word) is None for word in words])


def _test_re_word_in(test_string: str, word_to_find: str):
    return re.search(f"\\b{word_to_find}\\b", test_string, re.IGNORECASE)


def _transform_url(test_url: str):
    return (
        test_url.lower()
        .strip()
        .replace("https://", "")
        .replace("http://", "")
        .split("/")[0]
    )
