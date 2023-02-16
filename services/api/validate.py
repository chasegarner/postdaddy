import logging
from typing import Generator, Literal, Optional, TypedDict, Union, cast

import requests

from shared.content.filesystem import ContentFilesystem, FileRecord
from shared.error import ResourceNotFoundError, ValidationError
from shared.post_model import (
    ComputedPostRequestInfo,
    CreatePostRequest,
    CsvCreatePostRequest,
    CsvValidatedPostStub,
    MediaFileInfo,
)
from shared.principal import Principal
from shared.reddit.accessor import RedditConnectionsAccessor
from shared.reddit.authorization import RedditSecret, RefreshToken
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator import ContentValidator
from shared.util import is_in_future_with_minute_offset_iso_as_local


logger = logging.getLogger(__name__)


class _ValidationSuccess(TypedDict):
    status: Literal["success"]
    computed_post_info: ComputedPostRequestInfo


class _ValidationFailure(TypedDict):
    status: Literal["failure"]
    computed_post_info: Optional[ComputedPostRequestInfo]
    errors: dict[str, list[str]]


ValidationResult = Union[_ValidationSuccess, _ValidationFailure]


class FileValidator:
    def __init__(self, content_manager: ContentFilesystem):
        self._content_manager = content_manager

    def prefetch_files(
        self, principal_id: str, ids: list[str]
    ) -> dict[str, Optional[MediaFileInfo]]:
        files = self._content_manager.bulk_get_files(principal_id, ids)
        files_that_exist = {
            content["id"]: _make_media_info(content) for content in files
        }
        files_that_dont = {
            file_id: None for file_id in ids if file_id not in files_that_exist
        }
        return {**files_that_dont, **files_that_exist}

    def validate_file(
        self,
        principal_id: str,
        file_id: str,
        cache: Optional[dict[str, Optional[MediaFileInfo]]],
    ) -> Optional[MediaFileInfo]:
        if cache:
            return cache[file_id]
        else:
            if file := self._content_manager.get_file_info(principal_id, file_id):
                return _make_media_info(file)
        return None


def _make_media_info(file_record: FileRecord) -> MediaFileInfo:
    return {
        "file_id": file_record["id"],
        "content_type": "image",  # TODO
        "transforms": file_record.get("transforms", ""),
    }


class RedditValidationPipeline:
    def __init__(
        self,
        content_validator: ContentValidator,
        file_validator: FileValidator,
        reddit_secret: RedditSecret,
        reddit_accessor: RedditConnectionsAccessor,
    ):
        self._content_validator = content_validator
        self._file_validator = file_validator
        self._reddit_secret = reddit_secret
        self._reddit_accessor = reddit_accessor

    def validate_single_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
    ):
        validation_result = self._validate_common(
            principal, post_request, False, None, None, None
        )

        if validation_result["status"] == "failure":
            raise ValidationError(validation_result["errors"])

        return validation_result["computed_post_info"]

    def _validate_common(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        use_caches: bool,
        target_timezone: Optional[str],
        tokens: Optional[dict[str, Optional[RefreshToken]]] = None,
        sessions: Optional[dict[str, Optional[requests.Session]]] = None,
        file_cache: Optional[dict[str, Optional[MediaFileInfo]]] = None,
    ) -> ValidationResult:

        # Q: Why have the use_caches switch?
        # A: If creating a posts interactively, it's good to always fetch the latest rules data directly from
        # Reddit. This eliminates inconsistencies between stored/cached versions and the latest rules.
        # With bulk uploading, we don't care as much since the goal is to process all of the posts with speed.
        # Even so, it may be wise to use Redis as a caching mechanism in the future to speed up lookups and
        # share the caches between lambda instances.

        if tokens is None:
            tokens = {}
        if sessions is None:
            sessions = {}

        non_dynamic_errors: Optional[dict[str, list[str]]] = post_request.get("errors")
        if non_dynamic_errors is None:
            had_non_dynamic_errors = False
        else:
            had_non_dynamic_errors = (
                "title" in non_dynamic_errors
                or "content" in non_dynamic_errors
                or "link" in non_dynamic_errors
                or "subreddit" in non_dynamic_errors
                or "account" in non_dynamic_errors
                or "flair" in non_dynamic_errors
            )

            if non_dynamic_errors.get("account"):
                return {
                    "status": "failure",
                    "computed_post_info": None,
                    "errors": non_dynamic_errors,
                }

        errors: dict[str, list[str]] = non_dynamic_errors or {}

        try:
            if target_timezone and not is_in_future_with_minute_offset_iso_as_local(
                post_request["scheduled_date"], target_timezone, 2
            ):
                errors = _append_error(
                    errors,
                    "scheduled_date",
                    "Posts must be scheduled in the future, no more than 2 minutes in advance.",
                )
        except:
            errors = _append_error(errors, "scheduled_date", "Error in date format")

        try:
            token = tokens[post_request["account"]]
        except KeyError:
            try:
                token = self._get_reddit_refresh_token(
                    principal, post_request["account"]
                )
            except ResourceNotFoundError:
                token = None
            tokens[post_request["account"]] = token

        try:
            session = sessions[post_request["account"]]
        except KeyError:
            try:
                session = self._reddit_accessor.get_authorized_session(
                    principal.entity_id, post_request["account"]
                )
            except ResourceNotFoundError:
                session = None

        if not token or not session:
            errors = _append_error(
                errors,
                "account",
                "Reddit account not linked with PostDaddy",
            )
            token = None
            session = None
        else:
            post_request["account"] = token.account_name

        if had_non_dynamic_errors or token is None or session is None:
            # If we already have errors in a post, don't bother attempting to perform semantic validation
            return {"status": "failure", "computed_post_info": None, "errors": errors}

        post_errors = self._content_validator.validate_post(
            post_request, self._reddit_secret, token, use_caches
        )
        validation_errors = post_errors.errors
        if validation_errors:
            for field_name, field_errors in validation_errors.items():
                errors = _extend_errors(errors, field_name, field_errors)

        flair: Optional[UserVisibleLinkFlair] = None
        if post_request["content"]["flair"]:
            flair_id, flair_data = self._content_validator.validate_post_flair(
                session, token.account_name, post_request, use_caches
            )
            if flair_id:
                flair = flair_data
            else:
                errors = _append_error(errors, "flair", "Flair does not not exist")

        file_id = post_request["content"]["file_id"]
        media_info: Optional[MediaFileInfo] = None
        if file_id:
            media_info = self._file_validator.validate_file(
                principal.id, file_id, file_cache
            )
            if not media_info:
                errors = _append_error(
                    errors, "file_id", "Selected file does not exist."
                )

        if errors:
            return {
                "status": "failure",
                "computed_post_info": {
                    "subreddit_display_name": post_errors.subreddit_name,
                    "flair": flair,
                    "media_file_info": media_info,
                },
                "errors": errors,
            }

        return {
            "status": "success",
            "computed_post_info": {
                "subreddit_display_name": post_errors.subreddit_name,
                "flair": flair,
                "media_file_info": media_info,
            },
        }

    def validate_csv_posts(
        self,
        principal: Principal,
        entries: list[CsvCreatePostRequest],
        import_id: str,
        target_timezone: str,
    ) -> Generator[CsvValidatedPostStub, None, None]:
        logger.debug("Loading cached subreddit rules for import ID %s", import_id)
        self._content_validator.preload_rules(cast(list[CreatePostRequest], entries))
        logger.debug(
            "Finished loading cached subreddit rules for import ID %s", import_id
        )

        file_cache = self._file_validator.prefetch_files(
            principal.id,
            [
                post["content"]["file_id"]
                for post in entries
                if "file_id" in post["content"]
                and post["content"]["file_id"] is not None
            ],
        )

        tokens: dict[str, Optional[RefreshToken]] = {}
        sessions: dict[str, Optional[requests.Session]] = {}

        for row in entries:

            # This is here for partially completed import cases
            if row["marked_as_scheduled"]:
                yield {"data": row, "display": None}
                continue

            validation_result = self._validate_common(
                principal, row, True, target_timezone, tokens, sessions, file_cache
            )

            if validation_result["status"] == "success":
                yield {
                    "data": row,
                    "display": validation_result["computed_post_info"],
                }
            else:
                row["errors"] = validation_result["errors"]
                yield {"data": row, "display": validation_result["computed_post_info"]}

    def _get_reddit_refresh_token(self, principal: Principal, reddit_account_name: str):
        token_data = self._reddit_accessor.get_refresh_token(
            principal.entity_id, reddit_account_name
        )
        if not token_data:
            raise ResourceNotFoundError(
                f'Reddit account "{reddit_account_name}" not linked'
            )
        return token_data


def _append_error(
    errors: Optional[dict[str, list[str]]], row_name: str, value_to_append: str
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: [value_to_append]}
    if row_name in errors:
        errors[row_name].append(value_to_append)
    else:
        errors[row_name] = [value_to_append]

    return errors


def _extend_errors(
    errors: Optional[dict[str, list[str]]], row_name: str, values_to_append: list[str]
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: values_to_append}
    if row_name in errors:
        errors[row_name].extend(values_to_append)
    else:
        errors[row_name] = values_to_append

    return errors
