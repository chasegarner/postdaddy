from http import HTTPStatus
import logging
from typing import Literal, cast

import requests

from shared.reddit import MAIN_APP_USER_AGENT, error, reddit_request
from shared.reddit.about import get_info_for_subreddit
from shared.reddit.validator_model import (
    AboutSubreddit,
    PostRequirements,
    SubredditAttributes,
    SubredditErrorCode,
    SubredditMetadata,
    SubredditSpecificRules,
)
from shared.util import get_iso_time_string_from_epoch

_USER_SUBREDDIT_SPECIFIC_RULES: SubredditSpecificRules = {
    "title_blacklist": [],
    "title_required_words": [],
    "title_min_length": None,
    "title_max_length": None,
    "title_regex_requirements": [],
    "text_enabled": True,
    "text_body_mode": "optional",
    "text_body_blacklist": [],
    "text_body_required_words": [],
    "text_body_min_length": None,
    "text_body_max_length": None,
    "text_regex_requirements": [],
    "links_enabled": True,
    "link_blacklist": [],
    "link_whitelist": [],
    "images_enabled": True,
    "original_content_enabled": False,
    "original_content_required": False,
    "flair_enabled": False,
    "flair_required": False,
    "spoilers_enabled": True,
}


logger = logging.getLogger(__name__)


def provide_rules_using_subreddit(
    session: requests.Session, subreddit_name: str, username: str | None = None
) -> SubredditMetadata:

    data = _get_about_subreddit_or_error(session, subreddit_name, username)
    if isinstance(data, str):
        return {
            "code": data,
            "rules": None,
            "attributes": None,
        }

    if subreddit_name.lower().startswith("u_"):
        if username and not subreddit_name.lower() == f"u_{username.lower()}":
            return {"code": SubredditErrorCode.USER, "rules": None, "attributes": None}
        return {
            "code": None,
            "rules": _USER_SUBREDDIT_SPECIFIC_RULES,
            "attributes": _build_attributes(data),
        }

    requirements = _get_post_requirements(session, subreddit_name)

    if not requirements:
        return {
            "code": SubredditErrorCode.REDDIT_ERROR,
            "rules": None,
            "attributes": _build_attributes(data),
        }

    return {
        "code": None,
        "rules": {
            "title_blacklist": requirements["title_blacklisted_strings"],
            "title_required_words": requirements["title_required_strings"],
            "title_min_length": requirements["title_text_min_length"],
            "title_max_length": requirements["title_text_max_length"],
            "title_regex_requirements": requirements["title_regexes"],
            "text_enabled": data["submission_type"] != "link",
            "text_body_mode": _get_text_body_mode(
                requirements["body_restriction_policy"]
            ),
            "text_body_blacklist": requirements["body_blacklisted_strings"],
            "text_body_required_words": requirements["body_required_strings"],
            "text_body_min_length": requirements["body_text_min_length"],
            "text_body_max_length": requirements["body_text_max_length"],
            "text_regex_requirements": requirements["body_regexes"],
            "links_enabled": data["submission_type"] != "self",
            "link_blacklist": requirements["domain_blacklist"],
            "link_whitelist": requirements["domain_whitelist"],
            "images_enabled": data["allow_images"],
            "original_content_enabled": data["original_content_tag_enabled"],
            "original_content_required": data["all_original_content"],
            "flair_enabled": data["can_assign_link_flair"],
            "flair_required": requirements["is_flair_required"],
            "spoilers_enabled": data["spoilers_enabled"],
        },
        "attributes": _build_attributes(data),
    }


def _build_attributes(data: AboutSubreddit) -> SubredditAttributes:
    return {
        "display_name": data["display_name"],
        "nsfw": data["over18"],
        "title": data["title"],
        "description": data["public_description"],
        "icon_url": data["community_icon"].split("?", maxsplit=1)[0]
        if data["community_icon"] != ""
        else data["icon_img"],
        "subscriber_count": data["subscribers"],
        "created_date": get_iso_time_string_from_epoch(data["created"]),
    }


def _get_about_subreddit_or_error(
    session: requests.Session, subreddit_name: str, _username: str | None
):
    try:
        about_subreddit = get_info_for_subreddit(
            subreddit_name, session, MAIN_APP_USER_AGENT
        )
    except error.SubredditPrivate:
        return SubredditErrorCode.PRIVATE
    except error.SubredditBanned:
        return SubredditErrorCode.BANNED
    except error.SubredditQuarantined:
        return SubredditErrorCode.QUARANTINED
    except error.SubredditNoExist:
        return SubredditErrorCode.NO_EXIST
    except error.RedditError:
        return SubredditErrorCode.REDDIT_ERROR
    except error.SubredditError:
        return SubredditErrorCode.OTHER

    return about_subreddit


@reddit_request("/api/v1/<subreddit>/post_requirements")
def _get_post_requirements(session: requests.Session, subreddit_name: str):
    try:
        with session.get(
            f"https://oauth.reddit.com/api/v1/{subreddit_name}/post_requirements",
            headers={"User-Agent": MAIN_APP_USER_AGENT},
            allow_redirects=False,
            timeout=5,
        ) as page:
            if page.status_code != HTTPStatus.OK:
                logger.error(
                    "Failed to get post requirements from subreddit %s; error code is %s, error is %s",
                    subreddit_name,
                    page.status_code,
                    page.text,
                )
                return None
            return cast(PostRequirements, page.json())
    except requests.Timeout:
        logger.error(
            "Timed out while getting post requirements for r/%s", subreddit_name
        )
        return None


def _get_text_body_mode(original: Literal["none", "notAllowed", "required"]):
    if original == "notAllowed":
        return "title_only"
    elif original == "required":
        return "required"
    return "optional"
