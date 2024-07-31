from dataclasses import dataclass
import logging
from typing import TypedDict, cast

import regex as re

from indexing.handlers.subreddits.handler import (
    GroupedSubredditData,
    SubredditMetadataHandler,
)
from shared.reddit import flair as flair_lib
from shared.reddit.authorization import AuthorizedRedditSession
from shared.reddit.client import RedditClient
from shared.reddit.flair import UserVisibleLinkFlair, get_flair_for_subreddit
from shared.reddit.post_model import CreateRedditPostRequest
from shared.reddit.rules import provide_rules_using_subreddit
from shared.reddit.validator_model import (
    SubredditAttributes,
    SubredditContentRules,
    SubredditErrorCode,
    SubredditMetadata,
    SubredditSpecificRules,
)

logger = logging.getLogger(__name__)


@dataclass
class PostData:
    subreddit_name: str
    subreddit_content_rules: SubredditContentRules | None
    identified_flair: UserVisibleLinkFlair | None
    errors: dict[str, list[str]]


class _MatchedFlair(TypedDict):
    id: str | None
    flair: UserVisibleLinkFlair | None


class RedditContentValidator:
    def __init__(
        self,
        reddit_client: RedditClient,
        rules_handler: SubredditMetadataHandler,
    ):
        self._reddit_client = reddit_client
        self._rules_handler = rules_handler
        self._known_rules_and_flair: dict[str, GroupedSubredditData] = {}
        self._known_rules_per_user: dict[str, SubredditMetadata] = {}
        self._known_flair_per_user: dict[str, list[UserVisibleLinkFlair]] = {}
        # self._known_best_times: ...

    def preload_rules(self, posts: list[CreateRedditPostRequest]):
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
        post: CreateRedditPostRequest,
        session: AuthorizedRedditSession,
    ):
        subreddit_name = post["content"]["subreddit"]

        fetched_metadata = self.provide_metadata(post["content"]["subreddit"], session)
        fetched_flair = self.provide_flair(session, subreddit_name)

        if (reason := fetched_metadata["code"]) is not None:
            return PostData(subreddit_name, None, None, {"subreddit": [reason]})

        if attributes := fetched_metadata.get("attributes"):
            subreddit_display_name = attributes["display_name"]
        else:
            subreddit_display_name = subreddit_name
        account_name = post["account"]

        subreddit_content_rules: SubredditContentRules = {
            "nsfw": subreddit_rules["nsfw"],
            "allows_images": subreddit_rules["images_enabled"],
            "allow_videos": subreddit_rules["videos_enabled"],
            "allows_gifs": subreddit_rules["gifs_enabled"],
        }

        if (
            subreddit_display_name.startswith("u_")
            and account_name
            and subreddit_display_name.lower() != f"u_{account_name}".lower()
        ):
            return PostData(
                subreddit_display_name,
                subreddit_content_rules,
                None,
                {"subreddit": [SubredditErrorCode.USER]},
            )

        errors, flair = self._validate_post(
            post, subreddit_display_name, fetched_metadata, fetched_flair
        )

        return PostData(subreddit_display_name, subreddit_content_rules, flair, errors)

    def provide_metadata(
        self,
        subreddit_name: str,
        session: AuthorizedRedditSession,
    ):
        # First, look in the per-user rules cache
        per_user_rules_cache_key = f"{session.account_name}_{subreddit_name}"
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
            elif (
                indexed_metadata.metadata["attributes"]
                and indexed_metadata.metadata["attributes"]["is_restricted"]
            ):
                # If the index entry is restricted, we need a way to see if a user is allowed to post to the subreddit,
                # ideally without having to make multiple API calls
                pass
            else:
                return indexed_metadata.metadata

        # If the rules aren't cached or indexed, fetch them from Reddit directly
        fetched_rules = provide_rules_using_subreddit(
            self._reddit_client,
            session.access_token,
            subreddit_name,
            session.account_name,
        )

        # Save the rules for the user and the subreddit
        if fetched_rules["code"] != SubredditErrorCode.REDDIT_ERROR:
            self._known_rules_per_user[per_user_rules_cache_key] = fetched_rules

        return fetched_rules

    def _validate_post(
        self,
        post: CreateRedditPostRequest,
        subreddit_name: str,
        subreddit_metadata: SubredditMetadata,
        subreddit_flair: list[UserVisibleLinkFlair] | None,
    ):
        subreddit_rules = cast(SubredditSpecificRules, subreddit_metadata["rules"])
        subreddit_attributes = cast(
            SubredditAttributes, subreddit_metadata["attributes"]
        )

        errors: dict[str, list[str]] = {}
        title_errors = list(
            _validate_title(post["content"]["title"], subreddit_name, subreddit_rules)
        )

        if title_errors:
            errors["title"] = title_errors

        if (text_content := post["content"]["text"]) is not None:
            text_errors = list(
                _validate_text(text_content, subreddit_name, subreddit_rules)
            )
            if text_errors:
                errors["text"] = text_errors

        if link := post["content"]["link"]:
            link_errors = list(_validate_link(link, subreddit_name, subreddit_rules))
            if link_errors:
                errors["link"] = link_errors

        if post["content"]["file_id"]:
            media_errors = list(_validate_media(subreddit_name, subreddit_rules))
            if media_errors:
                errors["file_id"] = media_errors

        if not subreddit_attributes["can_user_post"]:
            errors["subreddit"] = [
                f"Cannot post to subreddit {post['content']['subreddit']}; subreddit is restricted"
            ]

        flair: UserVisibleLinkFlair | None = None
        if post["content"]["flair"]:
            identified_flair = self._validate_post_flair(post, subreddit_flair)
            if identified_flair is None:
                errors["flair"] = ["Flair could not be loaded"]
            elif identified_flair["id"] is not None:
                flair = identified_flair["flair"]
            else:
                errors["flair"] = ["Flair does not not exist"]

        return {
            **_validate_metadata(
                post, subreddit_name, subreddit_rules, subreddit_flair
            ),
            **errors,
        }, flair

    def validate_post_flair_id(self, flair_id: str, subreddit_name: str):
        # TODO: Validate post flair ID for posts being created/edited manually
        pass

    # Used by the CSV upload validation process
    def _validate_post_flair(
        self,
        post: CreateRedditPostRequest,
        subreddit_flair: list[UserVisibleLinkFlair] | None,
    ) -> _MatchedFlair | None:
        flair_to_find = post["content"]["flair"]

        if flair_to_find is None:
            return {"id": "", "flair": None}

        if subreddit_flair is None:
            return None

        return _attempt_match_flair(subreddit_flair, flair_to_find)

    def provide_flair(
        self,
        session: AuthorizedRedditSession,
        subreddit_name: str,
    ) -> list[UserVisibleLinkFlair] | None:
        if subreddit_name.lower().startswith("u_"):
            return []

        # Check if there's a cached version of flair for the current account and search
        # for a match.
        known_flair_per_user_key = f"{session.account_name}_{subreddit_name}"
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
        try:
            manually_loaded_flair = get_flair_for_subreddit(
                self._reddit_client, session.access_token, subreddit_name
            )
        except flair_lib.SubredditDoesNotExistError:
            manually_loaded_flair = []
        except flair_lib.FlairRetrievalError:
            manually_loaded_flair = None

        if manually_loaded_flair is not None:
            self._known_flair_per_user[known_flair_per_user_key] = manually_loaded_flair

        return manually_loaded_flair


def _attempt_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> _MatchedFlair:
    search = search.strip()

    if search == "":
        return {"id": "", "flair": None}

    if match := _exact_match_flair(known_flair, search):
        return match
    if match := _best_match_flair(known_flair, search):
        return match

    return {"id": None, "flair": None}


def _exact_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> _MatchedFlair | None:
    for flair in known_flair:
        if flair["t"] == "t":
            if search in {flair["v"], flair["id"]}:
                return {"id": flair["id"], "flair": flair}
        elif search in {flair["f"], flair["id"]}:
            return {"id": flair["id"], "flair": flair}
    return None


def _best_match_flair(
    known_flair: list[UserVisibleLinkFlair], search: str
) -> _MatchedFlair | None:
    for flair in known_flair:
        if flair["t"] == "t":
            flair_text = flair["v"]
            if flair_text.startswith(search):
                return {"id": flair["id"], "flair": flair}
        else:
            flair_text = flair["f"]
            if search in flair_text:
                return {"id": flair["id"], "flair": flair}
    return None


def _validate_title(title: str, subreddit_name: str, rules: SubredditSpecificRules):
    title_min_length = rules.get("title_min_length") or 2
    if len(title) < title_min_length:
        yield f"Title is too short for subreddit r/{subreddit_name}, minimum length is {title_min_length}"

    title_max_length = rules.get("title_max_length") or 300
    if len(title) > title_max_length:
        yield f"Title is too long for subreddit r/{subreddit_name}, maximum length is {title_max_length}"

    if not _contains_none(title, rules["title_blacklist"]):
        yield f"Title contains a disallowed word for the subreddit r/{subreddit_name}"

    if not _contains_any(title, rules["title_required_words"]):
        yield f"Title is missing a required word for the subreddit r/{subreddit_name}"

    if not _matches_any_regex(title, rules["title_regex_requirements"]):
        yield f"Title does not meet requirements for subreddit r/{subreddit_name}, must match at least one regular expressions"


def _validate_text(text: str, subreddit_name: str, rules: SubredditSpecificRules):
    if not rules["text_enabled"]:
        yield f"Subreddit r/{subreddit_name} does not allow text submissions"

    if rules["text_body_mode"] == "required" and text.strip() == "":
        yield f"Subreddit r/{subreddit_name} requires body text"

    if rules["text_body_mode"] == "title_only" and text.strip() != "":
        yield f"Subreddit r/{subreddit_name} does not allow body text in submissions"

    body_min_length = rules.get("text_body_min_length") or 0
    if len(text) < body_min_length:
        yield f"Text body is too short for subreddit r/{subreddit_name}, minimum length is {body_min_length}"

    body_max_length = rules.get("text_body_max_length") or 40_000
    if len(text) > body_max_length:
        yield f"Text body is too long for subreddit r/{subreddit_name}, maximum length is {body_max_length}"

    if not _contains_none(text, rules["text_body_blacklist"]):
        yield f"Text body contains a disallowed word for the subreddit r/{subreddit_name}"

    if not _contains_any(text, rules["text_body_required_words"]):
        yield f"Text body is missing a required word for the subreddit r/{subreddit_name}"

    if not _matches_any_regex(text, rules["text_regex_requirements"]):
        yield f"Text body does not meet requirements for subreddit r/{subreddit_name}, must match at least one regular expressions"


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


def _validate_media(subreddit_name: str, rules: SubredditSpecificRules):
    if not rules["links_enabled"]:
        yield f"Subreddit r/{subreddit_name} does not allow media submissions"


def _validate_metadata(
    post: CreateRedditPostRequest,
    subreddit_name: str,
    rules: SubredditSpecificRules,
    flair: list[UserVisibleLinkFlair] | None,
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
    if rules["flair_required"] and flair and post["content"].get("flair") is None:
        errors["flair"] = [f"Flair is required for posts in r/{subreddit_name}"]
    if not rules["spoilers_enabled"] and post["content"]["spoilers"]:
        errors["spoiler"] = [
            f"Spoilers flag is not allowed in subreddit r/{subreddit_name}"
        ]
    return errors


def _matches_any_regex(test_string: str, regex_patterns: list[str]):
    if len(regex_patterns) == 0:
        return True
    return any(re.search(pattern, test_string) for pattern in regex_patterns)


def _contains_any(test_string: str, words: list[str]):
    if len(words) == 0:
        return True
    return any(_test_re_word_in(test_string, word) for word in words)


def _contains_none(test_string: str, words: list[str]):
    return all(_test_re_word_in(test_string, word) is None for word in words)


def _test_re_word_in(test_string: str, word_to_find: str):
    escaped_string = re.escape(word_to_find)
    # TODO: I should unit test this
    return re.search(
        f"(?:(?=\\p{{P}}|\\p{{S}})|^|\\s|\\p{{P}}|\\p{{S}}){escaped_string}(?:(?<=\\p{{P}}|\\p{{S}})|$|\\s|\\p{{P}}|\\p{{S}})",
        test_string,
        re.IGNORECASE,
    )


def _transform_url(test_url: str):
    return (
        test_url.lower()
        .strip()
        .replace("https://", "")
        .replace("http://", "")
        .split("/")[0]
    )
