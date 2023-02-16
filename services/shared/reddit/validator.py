from dataclasses import dataclass
import logging
import re
from typing import Optional, cast

from praw import models as praw_models
from requests import Session

from indexing.handlers.subreddits.handler import (
    GroupedSubredditData,
    SubredditMetadataHandler,
)
from shared.post_model import CreatePostRequest
from shared.reddit.accessor import get_praw
from shared.reddit.authorization import (
    RedditSecret,
    RefreshToken,
)
from shared.reddit.flair import UserVisibleLinkFlair, get_flair_for_subreddit
from shared.reddit.rules import provide_rules_using_subreddit
from shared.reddit.validator_model import (
    SubredditErrorCode,
    SubredditMetadata,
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
        rules_handler: SubredditMetadataHandler,
    ):
        self._rules_handler = rules_handler
        self._known_rules_and_flair: dict[str, GroupedSubredditData] = {}
        self._known_rules_per_user: dict[str, SubredditMetadata] = {}
        self._known_flair_per_user: dict[str, list[UserVisibleLinkFlair]] = {}
        # self._known_best_times: ...

    def preload_rules(self, posts: list[CreatePostRequest]):
        cached_rules = self._rules_handler.batch_get_metadata(
            [
                post["content"]["subreddit"]
                for post in posts
                if post["content"]["subreddit"] not in self._known_rules_and_flair
            ]
        )
        self._known_rules_and_flair = {**self._known_rules_and_flair, **cached_rules}

        # cached_times = ...

    def validate_post(
        self,
        post: CreatePostRequest,
        reddit_secret: RedditSecret,
        refresh_token: RefreshToken,
        use_cache: bool,
    ):
        subreddit_name = post["content"]["subreddit"]

        if use_cache:
            fetched_rules = self._get_cached_metadata(
                post, reddit_secret, refresh_token
            )
        else:
            fetched_rules = self.provide_metadata(
                subreddit_name,
                refresh_token.account_name,
                reddit_secret,
                refresh_token.token,
            )

        result = self._check_with_rules(post, subreddit_name, fetched_rules)

        return result

    def _get_cached_metadata(
        self,
        post: CreatePostRequest,
        reddit_secret: RedditSecret,
        refresh_token: RefreshToken,
    ):
        subreddit_name = post["content"]["subreddit"]

        # First, look in the per-user rules cache
        per_user_rules_cache_key = f"{refresh_token.account_name}_{subreddit_name}"
        if per_user_cached_metadata := self._known_rules_per_user.get(
            per_user_rules_cache_key
        ):
            return per_user_cached_metadata

        # Then look in the index and global rules cache
        indexed_metadata = self._known_rules_and_flair.get(subreddit_name)
        if not indexed_metadata:
            indexed_metadata = self._rules_handler.get_metadata_and_flair(
                subreddit_name
            )
            if indexed_metadata:
                # Save data from the index to the cache, if it exists
                self._known_rules_and_flair[subreddit_name] = indexed_metadata

        if indexed_metadata:
            if indexed_metadata.metadata["code"] and indexed_metadata.metadata[
                "code"
            ] in {
                SubredditErrorCode.PRIVATE,
                SubredditErrorCode.USER,
            }:
                # We can't use the generalized rules cache for private subreddits, since the specific user may have
                # access to the subreddit. Same if we're dealing with a user page, since it may be the requesting
                # user's page.
                pass
            else:
                return indexed_metadata.metadata

        # If the rules aren't cached or indexed, fetch them from Reddit directly
        fetched_rules = self.provide_metadata(
            subreddit_name,
            refresh_token.account_name,
            reddit_secret,
            refresh_token.token,
        )

        # Save the rules for the user and the subreddit
        self._known_rules_per_user[per_user_rules_cache_key] = fetched_rules

        return fetched_rules

    def _check_with_rules(
        self,
        post: CreatePostRequest,
        subreddit_name: str,
        metadata: SubredditMetadata,
    ):
        if (reason := metadata["code"]) is not None:
            return PostErrors(subreddit_name, {"subreddit": [reason.title()]})

        subreddit_rules = cast(SubredditSpecificRules, metadata["rules"])
        subreddit_display_name = metadata["attributes"]["display_name"]

        return PostErrors(
            subreddit_display_name,
            self._validate_post(post, subreddit_display_name, subreddit_rules),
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

    def provide_metadata(
        self,
        subreddit_name: str,
        username: Optional[str],
        reddit_secret: RedditSecret,
        refresh_token: str,
    ):
        subreddit: praw_models.Subreddit = get_praw(
            reddit_secret, refresh_token
        ).subreddit(subreddit_name)
        return provide_rules_using_subreddit(
            subreddit,
            username,
        )

    def validate_post_flair_id(self, flair_id: str, subreddit_name: str):
        # TODO: Validate post flair ID for posts being created/edited manually
        pass

    # Used by the CSV upload validation process
    def validate_post_flair(
        self,
        session: Session,
        case_sensitive_account_name: str,
        post: CreatePostRequest,
        use_cache: bool,
    ):
        subreddit_name = post["content"]["subreddit"]
        flair_to_find = post["content"]["flair"]

        if flair_to_find is None:
            return "", None

        if use_cache:
            flair = self._get_cached_flair(session, case_sensitive_account_name, post)
        else:
            flair: list[UserVisibleLinkFlair] = get_flair_for_subreddit(
                session, subreddit_name
            )

        return _attempt_match_flair(flair, flair_to_find)

    def _get_cached_flair(
        self,
        session: Session,
        case_sensitive_account_name: str,
        post: CreatePostRequest,
    ):
        subreddit_name = post["content"]["subreddit"]

        # Check if there's a cached version of flair for the current account and search
        # for a match.
        known_flair_per_user_key = f"{case_sensitive_account_name}_{subreddit_name}"
        if user_cached := self._known_flair_per_user.get(known_flair_per_user_key):
            return user_cached

        # Then look in the index and global rules cache
        indexed_metadata = self._known_rules_and_flair.get(subreddit_name)
        if not indexed_metadata:
            indexed_metadata = self._rules_handler.get_metadata_and_flair(
                subreddit_name
            )
            if indexed_metadata:
                # Save data from the index to the cache, if it exists
                self._known_rules_and_flair[subreddit_name] = indexed_metadata

        if indexed_metadata:
            if indexed_metadata.metadata["code"] and indexed_metadata.metadata[
                "code"
            ] in {
                SubredditErrorCode.PRIVATE,
                SubredditErrorCode.USER,
            }:
                # We can't use the generalized rules cache for private subreddits, since the specific user may have
                # access to the subreddit. Same if we're dealing with a user page, since it may be the requesting
                # user's page.
                pass
            else:
                return indexed_metadata.flair

        # If flair isn't in the index or if a flair isn't found for a given account in the cache,
        # load the flairs as the user as a last ditch effort. Cache the results so they
        # can be used again without an API lookup.
        manually_loaded_flair: list[UserVisibleLinkFlair] = get_flair_for_subreddit(
            session, subreddit_name
        )
        self._known_flair_per_user[known_flair_per_user_key] = manually_loaded_flair
        return manually_loaded_flair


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
