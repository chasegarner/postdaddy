from collections.abc import Generator
import logging
from typing import Literal, TypedDict, cast

from indexing.handlers.subreddits.handler import SubredditPostsHandler
from shared.content.filesystem import ContentFilesystem, FileRecord, UploadcareUrlGetter
from shared.error import ResourceNotFoundError, ValidationError
from shared.post_model import (
    ComputedPostRequestInfo,
    CreatePostRequest,
    CsvCreatePostRequest,
    CsvValidatedPostStub,
    DisplayCsvValidatedPostStub,
    DisplayMediaFileInfo,
    MediaFileInfo,
    UserVisibleComputedPostRequestInfo,
)
from shared.principal import Principal
from shared.reddit import authorization as reddit_authorization
from shared.reddit.accessor import RedditConnectionsAccessor
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator import ContentValidator
from shared.util import is_in_future_with_minute_offset_iso_as_local

logger = logging.getLogger(__name__)

_media_url_resolver = UploadcareUrlGetter()


class _ValidationSuccess(TypedDict):
    status: Literal["success"]
    computed_post_info: ComputedPostRequestInfo


class _ValidationFailure(TypedDict):
    status: Literal["failure"]
    computed_post_info: ComputedPostRequestInfo | None
    errors: dict[str, list[str]]


ValidationResult = _ValidationSuccess | _ValidationFailure


class FileValidator:
    def __init__(self, content_manager: ContentFilesystem):
        self._content_manager = content_manager

    def prefetch_files(
        self, principal_id: str, ids: list[str]
    ) -> dict[str, MediaFileInfo | None]:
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
        cache: dict[str, MediaFileInfo | None] | None,
    ) -> MediaFileInfo | None:
        if cache:
            return cache[file_id]
        else:
            if file := self._content_manager.get_file_info(principal_id, file_id):
                return _make_media_info(file)
        return None


def _make_media_info(file_record: FileRecord) -> MediaFileInfo:
    return {
        "file_id": file_record["id"],
        "file_type": file_record["type"],
        "mime_type": file_record["mime"],
        # TODO (PD-5): There's potential for a bug here. If a user loads a CSV session, leaves it,
        # edits the media, and returns to the CSV session, there's a chance that the
        # old transforms will be used in the scheduled post. A TTL cache would reduce
        # the chances of this happening.
        "transforms": file_record.get("transforms"),
    }


class RedditValidationPipeline:
    def __init__(
        self,
        content_validator: ContentValidator,
        file_validator: FileValidator,
        reddit_secret: reddit_authorization.RedditSecret,
        reddit_accessor: RedditConnectionsAccessor,
        subreddit_posts_handler: SubredditPostsHandler,
    ):
        self._content_validator = content_validator
        self._file_validator = file_validator
        self._reddit_secret = reddit_secret
        self._reddit_accessor = reddit_accessor
        self._posts_handler = subreddit_posts_handler

    def validate_single_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
    ):
        validation_result = self._validate_common(principal, post_request)

        if validation_result["status"] == "failure":
            raise ValidationError(validation_result["errors"])

        return validation_result["computed_post_info"]

    def validate_single_post_without_guardrails(
        self, principal: Principal, post_request: CreatePostRequest
    ):
        errors: dict[str, list[str]] = {}

        media_info, errors = self._validate_file(principal, post_request, errors)

        post_info: ComputedPostRequestInfo = {
            "subreddit_display_name": post_request["content"]["subreddit"]
        }

        if media_info is not None:
            post_info["media_file_info"] = media_info

        return post_info

    def _validate_common(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        *,
        use_caches: bool = False,
        use_best_time: bool = False,
        target_timezone: str | None = None,
        sessions: dict[str, reddit_authorization.AuthorizedRedditSession | None]
        | None = None,
        file_cache: dict[str, MediaFileInfo | None] | None = None,
    ) -> ValidationResult:

        # Q: Why have the use_caches switch?
        # A: If creating a posts interactively, it's good to always fetch the latest rules data directly from
        # Reddit. This eliminates inconsistencies between stored/cached versions and the latest rules.
        # With bulk uploading, we don't care as much since the goal is to process all of the posts with speed.
        # Even so, it may be wise to use Redis as a caching mechanism in the future to speed up lookups and
        # share the caches between lambda instances.

        if sessions is None:
            sessions = {}

        non_dynamic_errors: dict[str, list[str]] | None = post_request.get("errors")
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

        using_best_time = False
        loading_best_time = False
        if target_timezone:
            if use_best_time:
                if post_request["content"]["subreddit"].lower().startswith("u_"):
                    errors = _append_error(
                        errors,
                        "scheduled_date",
                        "Best times are not available for user subreddits",
                    )
                else:
                    using_best_time = True
                    best_time_info = (
                        self._posts_handler.get_best_time_for_date_and_subreddit(
                            post_request["content"]["subreddit"].lower(),
                            post_request["scheduled_date"],
                            target_timezone,
                        )
                    )
                    if best_time_info["status"] == "ready":
                        post_request["scheduled_date"] = best_time_info["date"]
                    elif best_time_info["status"] == "pending":
                        loading_best_time = True
                    elif best_time_info["status"] == "unavailable":
                        errors = _append_error(
                            errors,
                            "scheduled_date",
                            f"Best times are unavailable (indexing is disabled)",
                        )
                    else:
                        errors = _append_error(
                            errors,
                            "scheduled_date",
                            f"Best times not available for this subreddit ({best_time_info['reason']})",
                        )
            try:
                if not is_in_future_with_minute_offset_iso_as_local(
                    post_request["scheduled_date"], target_timezone, 2
                ):
                    errors = _append_error(
                        errors,
                        "scheduled_date",
                        "Posts must be scheduled in the future, no more than 2 minutes in advance.",
                    )
            except ValueError:
                errors = _append_error(errors, "scheduled_date", "Error in date format")

        try:
            session = sessions[post_request["account"]]
        except KeyError:
            try:
                session = self._reddit_accessor.get_authorized_session(
                    principal.entity_id, post_request["account"]
                )
            except reddit_authorization.NonExistentConnectionError:
                errors = _append_error(
                    errors,
                    "account",
                    "Reddit account not linked with PostDaddy",
                )
                session = None
            except reddit_authorization.RedditServiceUnavaliableError:
                errors = _append_error(
                    errors,
                    "account",
                    "Reddit is probably down, please try again later",
                )
                session = None
            else:
                if not session:
                    errors = _append_error(
                        errors,
                        "account",
                        "Account must be relinked to PostDaddy",
                    )

        if session:
            post_request["account"] = session.account_name

        if had_non_dynamic_errors or session is None:
            # If we already have errors in a post, don't bother attempting to perform semantic validation
            return {"status": "failure", "computed_post_info": None, "errors": errors}

        post_errors = self._content_validator.validate_post(
            post_request, session, use_caches
        )
        validation_errors = post_errors.errors
        if validation_errors:
            for field_name, field_errors in validation_errors.items():
                errors = _extend_errors(errors, field_name, field_errors)

        flair: UserVisibleLinkFlair | None = None
        if post_request["content"]["flair"]:
            identified_flair = self._content_validator.validate_post_flair(
                session, post_request, use_caches
            )
            if identified_flair is None:
                errors = _append_error(errors, "flair", "Flair could not be loaded")
            elif identified_flair["id"] is not None:
                flair = identified_flair["flair"]
            else:
                errors = _append_error(errors, "flair", "Flair does not not exist")

        media_info, errors = self._validate_file(
            principal, post_request, errors, file_cache
        )

        post_info: ComputedPostRequestInfo = {
            "subreddit_display_name": post_errors.subreddit_name
        }

        if flair is not None:
            post_info["flair"] = flair

        if media_info is not None:
            post_info["media_file_info"] = media_info

        if using_best_time:
            post_info["computed_time"] = True

        if loading_best_time:
            post_info["loading_time"] = True

        if errors:
            return {
                "status": "failure",
                "computed_post_info": post_info,
                "errors": errors,
            }

        return {
            "status": "success",
            "computed_post_info": post_info,
        }

    def _validate_file(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        errors: dict[str, list[str]],
        file_cache: dict[str, MediaFileInfo | None] | None = None,
    ):
        file_id = post_request["content"]["file_id"]
        media_info: MediaFileInfo | None = None
        if file_id:
            media_info = self._file_validator.validate_file(
                principal.id, file_id, file_cache
            )
            if not media_info:
                errors = _append_error(
                    errors, "file_id", "Selected file does not exist"
                )
        return media_info, errors

    def validate_csv_posts(
        self,
        principal: Principal,
        entries: list[CsvCreatePostRequest],
        import_id: str,
        target_timezone: str,
    ) -> Generator[CsvValidatedPostStub, None, None]:
        return self._validate_csv_posts(principal, entries, import_id, target_timezone)

    def validate_csv_posts_for_display(
        self,
        principal: Principal,
        entries: list[CsvCreatePostRequest],
        import_id: str,
        target_timezone: str,
    ) -> Generator[DisplayCsvValidatedPostStub, None, None]:
        for entry in self._validate_csv_posts(
            principal, entries, import_id, target_timezone
        ):
            original_display = entry["display"]
            if original_display and "media_file_info" in original_display:
                info = original_display["media_file_info"]
                original_display = cast(
                    UserVisibleComputedPostRequestInfo, original_display
                )
                new_info: DisplayMediaFileInfo = {
                    "url": _media_url_resolver.get_preview_url(
                        info["file_id"], info["transforms"], info["file_type"]
                    ),
                    "file_id": info["file_id"],
                }
                original_display["media_file_info"] = new_info
            else:
                original_display = cast(
                    UserVisibleComputedPostRequestInfo, original_display
                )
            yield {"data": entry["data"], "display": original_display}

    def _validate_csv_posts(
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

        sessions: dict[str, reddit_authorization.AuthorizedRedditSession | None] = {}

        for row in entries:

            # This is here for partially completed import cases
            if row["marked_as_scheduled"]:
                yield {"data": row, "display": None}
                continue

            validation_result = self._validate_common(
                principal,
                row,
                use_caches=True,
                target_timezone=target_timezone,
                sessions=sessions,
                file_cache=file_cache,
                use_best_time=row["use_best_time"],
            )

            # Replace the flair text approximation for the flair ID
            if (
                validation_result["computed_post_info"] is not None
                and (
                    resolved_flair := validation_result["computed_post_info"].get(
                        "flair"
                    )
                )
                is not None
            ):
                row["content"]["flair"] = resolved_flair["id"]

            if validation_result["status"] == "success":
                row["content"]["subreddit"] = validation_result["computed_post_info"][
                    "subreddit_display_name"
                ]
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
    errors: dict[str, list[str]] | None, row_name: str, value_to_append: str
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: [value_to_append]}
    if row_name in errors:
        errors[row_name].append(value_to_append)
    else:
        errors[row_name] = [value_to_append]

    return errors


def _extend_errors(
    errors: dict[str, list[str]] | None, row_name: str, values_to_append: list[str]
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: values_to_append}
    if row_name in errors:
        errors[row_name].extend(values_to_append)
    else:
        errors[row_name] = values_to_append

    return errors
