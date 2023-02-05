from dataclasses import dataclass
import logging
import re
from typing import Literal, Optional, Union, cast

from praw import models as praw_models, Reddit
from prawcore import exceptions as pc_exceptions
from requests import Session

from indexing.handlers.subreddit_rules.handler import SubredditRulesHandler
from indexing.handlers.subreddit_rules.model import SubredditRulesDataRow
from shared.error import InvalidInputError, PreconditionError, ValidationError
from shared.post_model import CreatePostRequest
from shared.reddit.accessor import get_praw, get_praw_via_password
from shared.reddit.authorization import (
    RedditSecret,
    RefreshToken,
    ScriptAppRedditSecret,
)
from shared.reddit.flair import UserVisibleLinkFlair, get_flair_for_subreddit
from shared.reddit.validator_model import (
    ClientSideValidationRules,
    PostRequirements,
    SubredditAccessError,
    SubredditErrorCode,
    SubredditInfo,
    SubredditSpecificRules,
)


logger = logging.getLogger(__name__)


@dataclass
class PostErrors:
    subreddit_name: str
    errors: dict[str, list[str]]


class ContentValidator:
    def __init__(
        self,
        # reddit_secret: RedditSecret,
        # user_refresh_token: str,
        rules_handler: Optional[SubredditRulesHandler] = None,
    ):
        # self._reddit_client_get = lambda: get_praw(reddit_secret, user_refresh_token)
        self._real_client: Optional[Reddit] = None
        self._rules_handler = rules_handler
        self._known_rules: dict[str, SubredditRulesDataRow] = {}
        self._known_rules_per_user: dict[
            str, Union[ClientSideValidationRules, SubredditAccessError]
        ] = {}
        self._known_flair_per_user: dict[str, list[UserVisibleLinkFlair]] = {}

    # def validate_content(self, post_contents, subreddit: str):
    #     # TODO: If user is moderator, restrictions may not apply
    #     subreddit_handle: praw_models.Subreddit = self._reddit_client.subreddit(subreddit)
    #     subreddit_handle.post_requirements()

    def validate_post(
        self,
        post: CreatePostRequest,
        reddit_secret: RedditSecret,
        refresh_token: str,
    ):
        # This version doesn't use cached rules to validate.
        errors = self.get_post_errors(
            post, reddit_secret, refresh_token, allow_cached=False
        )
        if errors.errors:
            raise ValidationError(errors.errors)

        # Get the correct capitalization for the subreddit name
        post["content"]["subreddit"] = errors.subreddit_name

    def preload_rules(self, posts: list[CreatePostRequest]):
        if not self._rules_handler:
            raise PreconditionError("Shouldn't be able to get here...")

        cached_rules = self._rules_handler.get_batch(
            [name["content"]["subreddit"] for name in posts]
        )

        self._known_rules = {**self._known_rules, **cached_rules}

    def quick_validate(
        self,
        post: CreatePostRequest,
        reddit_secret: RedditSecret,
        refresh_token: RefreshToken,
    ):
        subreddit_name = post["content"]["subreddit"]
        rules = self._known_rules.get(subreddit_name)
        if rules:
            if rules["rules"]:
                logger.warning("Subreddit %s has cached rules", subreddit_name)
                return PostErrors(
                    subreddit_name,
                    self._validate_post(post, subreddit_name, rules["rules"]),
                )
            elif rules["code"]:
                if rules["code"] in [
                    SubredditErrorCode.NOEXIST,
                    SubredditErrorCode.BANNED,
                ]:
                    logger.warning("Subreddit %s has a cached terminal", subreddit_name)
                    return PostErrors(
                        subreddit_name, {"subreddit": [rules["code"].title()]}
                    )
        known_rules_key = f"{refresh_token.account_name}_{subreddit_name}"
        if user_cached := self._known_rules_per_user.get(known_rules_key):
            logger.warning(
                "Subreddit has a cached result for this user %s",
                refresh_token.account_name,
            )
            fetched_rules = user_cached
        else:
            logger.warning(
                "Subreddit %s has no cached rules or a non-terminal condition",
                subreddit_name,
            )
            fetched_rules = self.provide_rules(
                subreddit_name,
                refresh_token.account_name,
                reddit_secret,
                refresh_token.token,
            )

        result = self._check_with_rules(post, subreddit_name, fetched_rules)

        self._known_rules_per_user[known_rules_key] = fetched_rules

        return result

    def get_post_errors(
        self,
        post: CreatePostRequest,
        reddit_secret: RedditSecret,
        refresh_token: str,
        *,
        allow_cached: bool = False,
    ):
        subreddit_name = post["content"]["subreddit"]
        if self._rules_handler and allow_cached:
            rules = self._get_cached_rules(
                subreddit_name, post["account"], reddit_secret, refresh_token
            )
        else:
            rules = self.provide_rules(
                subreddit_name, post["account"], reddit_secret, refresh_token
            )
        return self._check_with_rules(post, subreddit_name, rules)

    def _check_with_rules(
        self,
        post: CreatePostRequest,
        subreddit_name: str,
        rules: Union[ClientSideValidationRules, SubredditAccessError],
    ):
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
        post: CreatePostRequest,
        subreddit_name: str,
        subreddit_rules: SubredditSpecificRules,
    ):
        errors: dict[str, list[str]] = {}
        title_errors = list(
            _validate_title(post["content"]["title"], subreddit_name, subreddit_rules)
        )

        if title_errors:
            errors["title"] = title_errors

        if text_content := post["content"].get("content"):
            text_errors = list(
                _validate_text(text_content, subreddit_name, subreddit_rules)
            )
            if text_errors:
                errors["content"] = text_errors

        if link := post["content"].get("link"):
            link_errors = list(_validate_link(link, subreddit_name, subreddit_rules))
            if link_errors:
                errors["link"] = link_errors

        return {**_validate_metadata(post, subreddit_name, subreddit_rules), **errors}

    def provide_rules(
        self,
        subreddit_name: str,
        username: Optional[str],
        reddit_secret: RedditSecret,
        refresh_token: str,
    ) -> Union[ClientSideValidationRules, SubredditAccessError]:
        return self._provide_rules(
            subreddit_name, username, get_praw(reddit_secret, refresh_token)
        )

    def provide_rules_from_script(
        self,
        subreddit_name: str,
        username: Optional[str],
        reddit_secret: ScriptAppRedditSecret,
    ) -> Union[ClientSideValidationRules, SubredditAccessError]:
        return self._provide_rules(
            subreddit_name, username, get_praw_via_password(reddit_secret)
        )

    def _provide_rules(
        self, subreddit_name: str, username: Optional[str], reddit: Reddit
    ) -> Union[ClientSideValidationRules, SubredditAccessError]:
        subreddit: praw_models.Subreddit = reddit.subreddit(subreddit_name)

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

    def _get_cached_rules(
        self,
        subreddit_name: str,
        username: Optional[str],
        reddit_secret: RedditSecret,
        refresh_token: str,
    ) -> Union[ClientSideValidationRules, SubredditAccessError]:
        if not self._rules_handler:
            raise PreconditionError("Shouldn't be able to get here...")
        cached = self._rules_handler.get_rules(subreddit_name)
        if cached:
            code = cached["code"]
            if (
                code is not None
                and code == SubredditErrorCode.BANNED
                or code == SubredditErrorCode.NOEXIST
            ):
                logger.warning("Found nonexistent or banned subreddit")
                return {"reason": code}
            if cached["rules"]:
                logger.warning("Found cached data for subreddit %s", subreddit_name)
                return {"user": None, "subreddit": cached["rules"]}
        logger.warning("Could not find cached data for subreddit %s", subreddit_name)
        return self.provide_rules(
            subreddit_name, username, reddit_secret, refresh_token
        )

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

    def validate_post_flair_id(self, flair_id: str, subreddit_name: str):
        # TODO: Validate post flair ID for posts being created/edited manually
        pass

    def validate_post_flair(
        self,
        session: Session,
        case_sensitive_account_name: str,
        post: CreatePostRequest,
    ):
        subreddit_name = post["content"]["subreddit"]
        flair_to_find = post["content"]["flair"]

        if flair_to_find is None:
            return "", None

        # Check if there's a cached version of flair for the current account and search
        # for a match.
        known_rules_key = f"{case_sensitive_account_name}_{subreddit_name}"
        if user_cached := self._known_flair_per_user.get(known_rules_key):
            return _attempt_match_flair(user_cached, flair_to_find)

        # Check if there's a cached version of flair loaded from the index and look for
        # a match from there.
        if rules := self._known_rules.get(subreddit_name):
            index_cached_flair = rules["flair"]
            if flair_id := _attempt_match_flair(index_cached_flair, flair_to_find):
                return flair_id

        # If flair isn't in the index or if a flair isn't found for a given account in the cache,
        # load the flairs as the user as a last ditch effort. Cache the results so they
        # can be used again without an API lookup.
        manually_loaded_flair: list[UserVisibleLinkFlair] = get_flair_for_subreddit(
            session, subreddit_name
        )
        self._known_flair_per_user[known_rules_key] = manually_loaded_flair

        return _attempt_match_flair(manually_loaded_flair, flair_to_find)


def _attempt_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> tuple[Optional[str], Optional[UserVisibleLinkFlair]]:
    search = search.strip()

    if search == "":
        return "", None

    if match := _exact_match_flair(known_flair, search):
        return match
    if match := _best_match_flair(known_flair, search):
        return match

    return None, None


def _exact_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> Optional[tuple[str, UserVisibleLinkFlair]]:
    for flair in known_flair:
        if flair["t"] == "t":
            if flair["v"] == search or flair["id"] == search:
                return flair["id"], flair
        else:
            if flair["f"] == search or flair["id"] == search:
                return flair["id"], flair


def _best_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> Optional[tuple[str, UserVisibleLinkFlair]]:
    search = search.lower()
    for flair in known_flair:
        if flair["t"] == "t":
            flair_text = flair["v"].lower()
            if flair_text.startswith(search):
                return flair["id"], flair
        else:
            flair_text = flair["f"]
            if search in flair_text:
                return flair["id"], flair


def _get_text_body_mode(original: Literal["none", "notAllowed", "required"]):
    if original == "notAllowed":
        return "title_only"
    elif original == "required":
        return "required"
    return "optional"


def _validate_title(title: str, subreddit_name: str, rules: SubredditSpecificRules):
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


def _validate_text(text: str, subreddit_name: str, rules: SubredditSpecificRules):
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


def _validate_link(link: str, subreddit_name: str, rules: SubredditSpecificRules):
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
    post: CreatePostRequest,
    subreddit_name: str,
    rules: SubredditSpecificRules,
):
    errors: dict[str, list[str]] = {}
    if not rules["original_content_enabled"] and post["content"]["original_content"]:
        errors["oc"] = [
            f"Cannot use the original content flag in subreddit r/{subreddit_name}"
        ]
    if rules["original_content_required"] and not post["content"]["original_content"]:
        errors["oc"] = [
            f"Must use the original content flag in subreddit r/{subreddit_name}"
        ]
    if not rules["flair_enabled"] and post["content"].get("flair"):
        errors["flair"] = [
            f"User-selected flair is not allowed in subreddit r/{subreddit_name}"
        ]
    if not rules["spoilers_enabled"] and post["content"]["spoilers"]:
        errors["spoiler"] = [
            f"Spoilers flag is not allowed in subreddit r/{subreddit_name}"
        ]
    return errors


def _matches_all_regexes(test_string: str, regex_patterns: list[str]):
    return all(
        [re.match(re.escape(pattern), test_string) for pattern in regex_patterns]
    )


def _contains_all(test_string: str, words: list[str]):
    return all([_test_re_word_in(test_string, word) for word in words])


def _contains_none(test_string: str, words: list[str]):
    return all([_test_re_word_in(test_string, word) is None for word in words])


def _test_re_word_in(test_string: str, word_to_find: str):
    escaped_string = re.escape(word_to_find)
    return re.search(f"\\b{escaped_string}\\b", test_string, re.IGNORECASE)


def _transform_url(test_url: str):
    return (
        test_url.lower()
        .strip()
        .replace("https://", "")
        .replace("http://", "")
        .split("/")[0]
    )
