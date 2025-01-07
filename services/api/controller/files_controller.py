import functools
from typing import ReadOnly, TypedDict

from shared.content.filesystem import (
    ContentClassification,
    ContentFilesystem,
    ContentFilters,
    ContentType,
    FileDoesNotExistError,
    FilenameInUseError,
    FileRecord,
    FileSortBy,
    InvalidTagValueError,
    TagLimitExceededError,
    TooManyTagsError,
)
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer
from shared.dynamo import QueryOpArgs
from shared.error import ConflictError, InvalidInputError, ResourceNotFoundError
from shared.pagination import CursorManager
from shared.principal import Principal
from shared.reddit.file_metadata import (
    RedditMetadataManager,
    RedditPostDestinationFilter,
)
from shared.subscription import SubscriptionManager
from shared.teams import Permission, require
from shared.usage import UsageManager


class _InnerFilesCursor(TypedDict):
    query: ReadOnly[QueryOpArgs]
    sr: ReadOnly[None]


class _FilesCursor(TypedDict):
    files: ReadOnly[list[FileRecord]]
    cursor: ReadOnly[str | None]


class FilesController:
    def __init__(
        self,
        *,
        content_manager: ContentFilesystem,
        cursor_manager: CursorManager,
        reddit_metadata_manager: RedditMetadataManager,
        subscription_manager: SubscriptionManager,
        tag_manager: TagManager,
        uc_authorizer: UcAuthorizer,
        usage_manager: UsageManager,
    ):
        self._content_manager = content_manager
        self._cursor_manager = cursor_manager
        self._reddit_metadata_manager = reddit_metadata_manager
        self._subscription_manager = subscription_manager
        self._tag_manager = tag_manager
        self._uc_authorizer = uc_authorizer
        self._usage_manager = usage_manager

    @require(Permission.UPLOAD_CONTENT)
    def get_signed_upload_url_params(self, principal: Principal):
        subscription = self._subscription_manager.get_subscription(principal.entity_id)
        storage_bytes = self._subscription_manager.get_limits(
            subscription, email_verified=principal.user.email_verified
        )["storage_bytes"]
        if (
            storage_bytes
            and self.get_file_usage_stats(principal)["size"] >= storage_bytes
        ):
            return None
        return self._uc_authorizer.get_signed_upload_parameters(principal)

    def get_all_files(
        self,
        principal: Principal,
        *,
        sort_by: FileSortBy,
        ascending: bool,
        tag: str | None,
        content_type: ContentType | None,
        content_classification: ContentClassification | None,
        subreddit_filter: RedditPostDestinationFilter | None,
    ) -> _FilesCursor:
        filters: ContentFilters = {
            "classifications": (
                None if content_classification is None else [content_classification]
            ),
            "filename_starts_with": None,
            "mime_types": None,
            "tags": None if tag is None else [tag],
            "types": None if content_type is None else [content_type],
        }

        if subreddit_filter:
            filter_function = functools.partial(
                self._reddit_metadata_manager.make_destination_filter, subreddit_filter
            )
        else:
            filter_function = None

        subreddit_metadata_key = (
            f"reddit_destination_{subreddit_filter['subreddit'].lower()}"
            if subreddit_filter and subreddit_filter["subreddit"] is not None
            else "reddit_destination"
        )

        files_data = self._content_manager.get_files(
            principal.id,
            sort_by=sort_by,
            ascending=ascending,
            filters=filters,
            metadata_filters=(
                {subreddit_metadata_key: filter_function} if filter_function else None
            ),
        )

        cursor = {"query": files_data["next_args"], "sr": subreddit_filter}

        return {
            "files": files_data["files"],
            "cursor": (
                self._cursor_manager.encrypt_cursor(cursor)
                if files_data["next_args"] is not None
                else None
            ),
        }

    def get_all_files_subsequent(
        self, principal: Principal, cursor: str
    ) -> _FilesCursor:
        decrypted_cursor = self._cursor_manager.decrypt_cursor(
            cursor, _InnerFilesCursor
        )

        files_data = self._content_manager.get_files_subsequent(
            principal.id, decrypted_cursor["query"], metadata_filters=None
        )

        next_cursor = {"query": files_data["next_args"], "sr": decrypted_cursor["sr"]}

        return {
            "files": files_data["files"],
            "cursor": (
                self._cursor_manager.encrypt_cursor(next_cursor)
                if files_data["next_args"] is not None
                else None
            ),
        }

    def get_single_file(self, principal: Principal, file_id: str):
        return self._content_manager.get_file_info(principal.id, file_id)

    def get_all_content_tags(self, principal: Principal):
        return self._tag_manager.get_tags_list(principal.id)

    @require(Permission.EDIT_CONTENT)
    def update_content_filename(
        self, principal: Principal, file_id: str, new_filename: str
    ):
        try:
            return self._content_manager.update_filename(
                principal.id, file_id, new_filename
            )
        except FileDoesNotExistError as e:
            error_message = f"File with id {e.file_id} does not exist"
            raise ResourceNotFoundError(error_message)
        except FilenameInUseError as e:
            error_message = f'The name "{e.filename}" is in use by another file.'
            raise ConflictError(error_message)

    def add_tag_to_file(
        self,
        principal: Principal,
        file_id: str,
        tag_to_add: str,
    ):
        try:
            return self._content_manager.add_tag_to_file(
                principal.id, file_id, tag_to_add
            )
        except FileDoesNotExistError as e:
            error_message = f"File with id {e.file_id} does not exist"
            raise ResourceNotFoundError(error_message)
        except InvalidTagValueError as e:
            error_message = f'Tag "{e.tag_value}" is not valid'
            raise InvalidInputError(error_message)
        except TagLimitExceededError as e:
            error_message = f"Cannot assign more than {e.limit} tags per account"
            raise InvalidInputError(error_message)
        except TooManyTagsError as e:
            error_message = f"Cannot assign more than {e.limit} tags per file"
            raise InvalidInputError(error_message)

    def delete_tag_from_file(
        self,
        principal: Principal,
        file_id: str,
        tag_to_delete: str,
    ):
        try:
            return self._content_manager.delete_tag_from_file(
                principal.id, file_id, tag_to_delete
            )
        except FileDoesNotExistError as e:
            error_message = f"File with id {e.file_id} does not exist"
            raise ResourceNotFoundError(error_message)

    @require(Permission.EDIT_CONTENT)
    def update_content_comment(
        self, principal: Principal, file_id: str, new_comment: str
    ):
        try:
            return self._content_manager.update_file(
                principal.id, file_id, {"comment": new_comment}
            )
        except FileDoesNotExistError as e:
            error_message = f"File with id {e.file_id} does not exist"
            raise ResourceNotFoundError(error_message)

    @require(Permission.EDIT_CONTENT)
    def update_content_classification(
        self,
        principal: Principal,
        file_id: str,
        new_classification: ContentClassification,
    ):
        try:
            return self._content_manager.update_file(
                principal.id, file_id, {"classification": new_classification}
            )
        except FileDoesNotExistError as e:
            error_message = f"File with id {e.file_id} does not exist"
            raise ResourceNotFoundError(error_message)

    @require(Permission.DELETE_CONTENT)
    def delete_content_files(self, principal: Principal, file_ids: list[str]):
        return self._content_manager.delete_files(principal.id, file_ids)

    @require(Permission.DELETE_CONTENT)
    def check_content_files_for_dependencies(
        self, principal: Principal, file_ids: list[str]
    ):
        return self._content_manager.get_post_dependency_counts(principal.id, file_ids)

    def get_file_upload_status_codes(self, principal: Principal, file_ids: list[str]):
        return self._content_manager.get_upload_status_codes(principal.id, file_ids)

    def get_file_usage_stats(self, principal: Principal):
        return self._usage_manager.get_file_quota_info(principal.id)
