from collections.abc import Iterable
from decimal import Decimal
import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict, TypeVar, cast

from shared.date import get_iso_time_string
from shared.dynamo import ConditionError, DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_expression import EqExpression
from shared.error import ConflictError, PreconditionError
from shared.principal import Principal, SimplePrincipal
from shared.reddit.post_model import CreateRedditPostRequest, CsvCreateRedditPostRequest

_PARTITION_KEY_NAME: Final = "principal_id"
_SORT_KEY_NAME: Final = "session_key"
_IMPORT_SESSION_KEY_PREFIX: Final = "session_"


logger: Final = logging.getLogger(__name__)


class _ImportTableKeys(TypedDict):
    principal_id: ReadOnly[str]  # {principal_id}_{context_id}
    session_key: ReadOnly[str]


class ImportSessionRecord(_ImportTableKeys):
    # session_key: session_<file_checksum>
    upload_date: ReadOnly[str]
    filename: ReadOnly[str]
    uploaded_by: ReadOnly[str]
    last_edited_by: ReadOnly[str | None]
    last_modified: ReadOnly[
        str
    ]  # This isn't optional because open import sessions are sorted by this field
    post_count: ReadOnly[int | Decimal]
    type: ReadOnly[Literal["session"]]


class _UserVisibleSessionRecord(TypedDict):
    import_id: ReadOnly[str]
    from_filename: ReadOnly[str]
    upload_date: ReadOnly[str]
    # uploaded_by: ReadOnly[str]
    # last_edited_by: ReadOnly[str]
    last_modified: ReadOnly[str]


class _CsvCreateRedditPostRequestWithKeys(_ImportTableKeys, CsvCreateRedditPostRequest):
    # session_key: post_<file-checksum>_<post-id>
    pass


T = TypeVar("T")


class RedditPostImporter:
    def __init__(self, post_table_adapter: DynamoAdapter):
        self._handle = post_table_adapter

    def get_all_active_import_sessions(
        self,
        principal: SimplePrincipal,
    ) -> list[_UserVisibleSessionRecord]:
        query = QueryArgsBuilder(_build_principal_id_key(principal)).begins_with(
            _SORT_KEY_NAME, _IMPORT_SESSION_KEY_PREFIX
        )
        active_imports = list(self._handle.query_all(query))
        active_imports = cast(list[ImportSessionRecord], active_imports)
        return [
            _make_user_facing_session_data(key)
            for key in sorted(
                active_imports,
                key=lambda item: item["last_modified"],
                reverse=True,
            )
        ]

    def get_import_session(self, principal: Principal, import_session_id: str):
        record = self._get_session_record(principal, import_session_id)
        if not record:
            return None
        return _make_user_facing_session_data(record)

    def _get_session_record(self, principal: SimplePrincipal, import_session_id: str):
        keys: _ImportTableKeys = {
            _PARTITION_KEY_NAME: _build_principal_id_string(principal),
            _SORT_KEY_NAME: _build_import_session_string(import_session_id),
        }
        return self._handle.read_typed(keys, ImportSessionRecord)

    def get_imported_posts_from_session(
        self, principal: Principal, import_session_id: str
    ):
        posts = self._get_imported_posts_from_session(principal, import_session_id)
        return _remove_table_keys_from_post_stubs(posts)

    def _get_imported_posts_from_session(
        self, principal: SimplePrincipal, import_session_id: str
    ) -> list[_CsvCreateRedditPostRequestWithKeys]:
        session_info = self._get_session_record(principal, import_session_id)
        if not session_info:
            return []
        query = QueryArgsBuilder(_build_principal_id_key(principal)).between_many(
            _SORT_KEY_NAME,
            _make_ranges(int(session_info["post_count"]), 200, 1),
            f"post_{import_session_id}_",
        )
        posts = list(
            self._handle.query_all_parallel(query, task_name="GetImportedPosts")
        )
        logger.warning("Got %d posts", len(posts))
        return cast(list[_CsvCreateRedditPostRequestWithKeys], posts)

    def get_pending_post(
        self, principal: Principal, import_session_id: str, index: int
    ):
        result = self._handle.read(
            _build_principal_id_key(principal),
            _build_pending_post_key(import_session_id, index),
        )
        result = cast(_CsvCreateRedditPostRequestWithKeys, result)
        return _remove_table_keys_from_post_stubs([result])[0]

    def get_pending_posts(
        self,
        principal: Principal,
        import_session_id: str,
        indices: list[int],
    ):
        results = self._handle.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: _build_principal_id_string(principal),
                    _SORT_KEY_NAME: _build_pending_post_string(
                        import_session_id, index
                    ),
                }
                for index in frozenset(indices)
            ]
        )
        results = cast(list[_CsvCreateRedditPostRequestWithKeys], results)
        return _remove_table_keys_from_post_stubs(results)

    def write_pending_posts(
        self,
        principal: Principal,
        import_session_id: str,
        csv_filename: str,
        posts: list[CsvCreateRedditPostRequest],
        filenames_to_file_ids_map: dict[str, str | None],
    ):
        # In-place modification
        for i in range(len(posts)):
            filename = posts[i]["content"]["file_id"]
            if not filename:
                continue
            matching_file_id = filenames_to_file_ids_map[filename.lower()]
            if matching_file_id is not None:
                posts[i]["content"]["file_id"] = matching_file_id

        # This entry point assumes that posts have been validated syntactically and semantically in the pipeline.
        upload_date = get_iso_time_string()

        self._write_session_record(
            principal,
            import_session_id,
            len(posts),
            csv_filename,
            upload_date,
        )
        temp_posts = _add_table_keys_to_post_stubs(principal, import_session_id, posts)
        self._write_pending_posts(temp_posts)

    def _write_pending_posts(self, posts: list[_CsvCreateRedditPostRequestWithKeys]):
        casted_posts = cast(list[dict[str, Any]], posts)
        self._handle.batch_write(casted_posts)

    def _write_session_record(
        self,
        principal: Principal,
        import_session_id: str,
        post_count: int,
        filename: str,
        upload_date: str,
    ):
        record: ImportSessionRecord = {
            _PARTITION_KEY_NAME: _build_principal_id_string(principal),
            _SORT_KEY_NAME: _build_import_session_string(import_session_id),
            "upload_date": upload_date,
            "uploaded_by": principal.user.id,
            "last_modified": upload_date,
            "last_edited_by": None,
            "filename": filename,
            "post_count": post_count,
            "type": "session",
        }
        self._handle.write(record)

    def delete_import_session(self, principal: SimplePrincipal, import_session_id: str):
        logger.debug("Getting all posts from session %s", import_session_id)
        posts = self._get_imported_posts_from_session(principal, import_session_id)
        logger.debug("Done getting posts from session %s", import_session_id)

        logger.debug("Starting batch delete for session %s", import_session_id)
        self._handle.batch_delete(
            [
                {
                    _PARTITION_KEY_NAME: post[_PARTITION_KEY_NAME],
                    _SORT_KEY_NAME: post[_SORT_KEY_NAME],
                }
                for post in posts
            ]
        )
        logger.debug("Batch delete complete for session %s", import_session_id)

        # The session is deleted after the post rows because _get_imported_posts_from_session looks up the session record
        self._handle.delete(
            _build_principal_id_key(principal),
            _build_import_session_key(import_session_id),
        )

    def mark_post_as_deleted(
        self, principal: Principal, import_session_id: str, index: int
    ):
        self._update_post_deleted_status(
            principal, import_session_id, index, deleted=True
        )
        self._touch_session(principal, import_session_id)

    def mark_post_as_restored(
        self, principal: Principal, import_session_id: str, index: int
    ):
        self._update_post_deleted_status(
            principal, import_session_id, index, deleted=False
        )
        self._touch_session(principal, import_session_id)

    def _update_post_deleted_status(
        self, principal: Principal, import_session_id: str, index: int, *, deleted: bool
    ):
        try:
            self._handle.update_if(
                _build_principal_id_key(principal),
                sort_key=_build_pending_post_key(import_session_id, index),
                values_to_update={"marked_as_deleted": deleted},
                condition=EqExpression("marked_as_scheduled", test=False),
            )
        except ConditionError:
            error_message = "Selected post was already scheduled"
            raise ConflictError(error_message)

    # TODO: Deprecated, having to individually update each post is a bottleneck.
    # Remove this if update_and_schedule_posts works as intended.
    def mark_post_as_scheduled(
        self, principal: Principal, import_session_id: str, index: int
    ):
        try:
            self._handle.update(
                _build_principal_id_key(principal),
                _build_pending_post_key(import_session_id, index),
                {"marked_as_scheduled": True},
                strict_update=True,
            )
        except ConditionError:
            error_message = "Requested post does not exist"
            raise ConflictError(error_message)
        self._touch_session(principal, import_session_id)

    def update_and_schedule_posts(
        self,
        principal: Principal,
        import_session_id: str,
        posts: Iterable[CsvCreateRedditPostRequest],
    ):
        posts_with_keys = _add_table_keys_to_post_stubs(
            principal, import_session_id, posts
        )
        for post in posts_with_keys:
            post["marked_as_scheduled"] = True
        self._handle.batch_write(
            _add_table_keys_to_post_stubs(principal, import_session_id, posts_with_keys)
        )

    def update_post(
        self,
        principal: Principal,
        import_session_id: str,
        index: int,
        new_post: CreateRedditPostRequest,
    ):
        try:
            self._handle.update_if(
                _build_principal_id_key(principal),
                sort_key=_build_pending_post_key(import_session_id, index),
                values_to_update={
                    **new_post,
                    "errors": None,
                    "edited_after_upload": True,
                },
                condition=EqExpression("marked_as_scheduled", test=False),
            )
        except ConditionError:
            error_message = "Cannot update a post that has already been scheduled"
            raise ConflictError(error_message)
        self._touch_session(principal, import_session_id)

    def _touch_session(self, principal: Principal, import_session_id: str):
        try:
            self._handle.update(
                _build_principal_id_key(principal),
                _build_import_session_key(import_session_id),
                {
                    "last_modified": get_iso_time_string(),
                    "last_edited_by": principal.user.id,
                },
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to update the last modify time/user for the import session (%s)",
                import_session_id,
            )


def _add_table_keys_to_post_stubs(
    principal: Principal,
    import_session_id: str,
    posts: Iterable[CsvCreateRedditPostRequest],
) -> list[_CsvCreateRedditPostRequestWithKeys]:
    for post in posts:
        post_with_keys = cast(_CsvCreateRedditPostRequestWithKeys, post)
        post_with_keys[_PARTITION_KEY_NAME] = _build_principal_id_string(principal)
        post_with_keys[_SORT_KEY_NAME] = _build_pending_post_string(
            import_session_id, int(post["csv_index"])
        )
    return cast(list[_CsvCreateRedditPostRequestWithKeys], posts)


def _remove_table_keys_from_post_stubs(
    posts: Iterable[_CsvCreateRedditPostRequestWithKeys],
):
    casted_posts = cast(list[dict[str, Any]], posts)
    for post in casted_posts:
        del post[_SORT_KEY_NAME]
        del post[_PARTITION_KEY_NAME]

    return cast(list[CsvCreateRedditPostRequest], casted_posts)


def _build_principal_id_key(principal: SimplePrincipal) -> DynamoKey:
    return {
        "name": _PARTITION_KEY_NAME,
        "value": _build_principal_id_string(principal),
    }


def _build_principal_id_string(principal: SimplePrincipal):
    return f"{principal.entity_id}_{principal.context_id}"


def _build_import_session_key(import_session_id: str) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _build_import_session_string(import_session_id),
    }


def _build_import_session_string(import_session_id: str):
    return f"{_IMPORT_SESSION_KEY_PREFIX}{import_session_id}"


def _build_pending_post_key(import_session_id: str, index: int) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _build_pending_post_string(import_session_id, index),
    }


def _build_pending_post_string(import_session_id: str, index: int):
    if index >= 10_000:
        error_message = "Shouldn't have more than 9,999 rows"
        raise PreconditionError(error_message)
    return f"post_{import_session_id}_{index:04}"


def _make_user_facing_session_data(
    record: ImportSessionRecord,
) -> _UserVisibleSessionRecord:
    return {
        "import_id": record[_SORT_KEY_NAME].split("_")[-1],
        "from_filename": record["filename"],
        "upload_date": record["upload_date"],
        "last_modified": record["last_modified"],
    }


def _make_ranges(total: int, chunk_size: int, starts_with: int = 0):
    chunk_count = total // chunk_size
    remainder = total % chunk_size

    chunks: list[tuple[str, str]] = []

    for i in range(chunk_count):
        minimum = (i * chunk_size) + starts_with
        maximum = minimum + chunk_size - 1
        chunks.append((f"{minimum:04}", f"{maximum:04}"))

    if remainder:
        minimum = (chunk_size * chunk_count) + starts_with
        maximum = minimum + remainder - 1
        chunks.append((f"{minimum:04}", f"{maximum:04}"))

    return chunks
