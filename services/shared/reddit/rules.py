from typing import Literal, Optional, cast

from praw import models as praw_models
from prawcore import exceptions as pc_exceptions

from shared.error import InvalidInputError
from shared.reddit.validator_model import (
    PostRequirements,
    SubredditErrorCode,
    SubredditInfo,
    SubredditMetadata,
)


def provide_rules_using_subreddit(
    subreddit: praw_models.Subreddit, username: Optional[str] = None
) -> SubredditMetadata:
    error = _check_access_permissions(subreddit, username)
    if error:
        return {
            "code": error,
            "rules": None,
            "attributes": {
                "display_name": "",
                "nsfw": False,
                "title": "",
                "description": "",
                "icon_url": "",
            },
        }

    requirements = cast(PostRequirements, subreddit.post_requirements())
    info = cast(SubredditInfo, vars(subreddit))

    icon_url = (
        subreddit.community_icon
        if subreddit.community_icon != ""
        else subreddit.icon_img
    )

    return {
        "code": None,
        "rules": {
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
        "attributes": {
            "display_name": subreddit.display_name,
            "nsfw": subreddit.over18,
            "title": subreddit.title,
            "description": subreddit.public_description,
            "icon_url": icon_url,
        },
    }


def _check_access_permissions(
    subreddit: praw_models.Subreddit, username: Optional[str]
):
    if len(subreddit.display_name) < 3:
        raise InvalidInputError("Invalid subreddit name")

    try:
        subreddit.subreddit_type
    except pc_exceptions.Redirect:
        return SubredditErrorCode.NOEXIST
    except pc_exceptions.Forbidden:
        return SubredditErrorCode.PRIVATE
    except pc_exceptions.NotFound:
        return SubredditErrorCode.BANNED
    except ValueError:
        raise InvalidInputError("Invalid subreddit name")

    if subreddit.display_name.startswith("u_"):
        if username:
            if subreddit.display_name == f"u_{username}":
                return
        return SubredditErrorCode.USER


def _get_text_body_mode(original: Literal["none", "notAllowed", "required"]):
    if original == "notAllowed":
        return "title_only"
    elif original == "required":
        return "required"
    return "optional"
