from decimal import Decimal
import logging
from typing import Any, Optional, TypeVar, TypedDict, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_expression import EqExpression
from shared.error import PreconditionError
from shared.post_model import CreatePostRequest, CsvCreatePostRequest
from shared.util import get_iso_time_string


_PRINCIPAL_ID_NAME = "principal_id"
_SESSION_KEY_NAME = "session_key"
_IMPORT_SESSION_KEY_PREFIX = "session_"


logger = logging.getLogger(__name__)


class _ImportTableKeys(TypedDict):
    principal_id: str  # {principal_id}_{context_id}
    session_key: str


class _SessionRecord(_ImportTableKeys):
    # session_key: session_<file_checksum>
    upload_date: str
    completed_date: Optional[str]
    filename: str
    uploaded_by: str
    last_edited_by: Optional[str]
    last_modified: str  # This isn't optional because open import sessions are sorted by this field
    post_count: int | Decimal


class _UserVisibleSessionRecord(TypedDict):
    import_id: str
    from_filename: str
    upload_date: str
    # uploaded_by: str
    # last_edited_by: str
    last_modified: str


class CsvCreatePostRequestWithKeys(_ImportTableKeys, CsvCreatePostRequest):
    # session_key: post_<file-checksum>_<post-id>
    pass


T = TypeVar("T")


# TODO: Set a maximum limit of open import sessions


class RedditPostImporter:
    def __init__(self, post_table_adapter: DynamoAdapter):
        self._handle = post_table_adapter

    def get_all_active_import_sessions(
        self, principal_id: str, context_id: str
    ) -> list[_UserVisibleSessionRecord]:
        query = QueryArgsBuilder(
            _build_principal_id_key(principal_id, context_id)
        ).begins_with(_SESSION_KEY_NAME, _IMPORT_SESSION_KEY_PREFIX)
        active_imports = list(self._handle.query_all(query))
        active_imports = cast(list[_SessionRecord], active_imports)
        return [
            _make_user_facing_session_data(key)
            for key in sorted(
                active_imports,
                key=lambda item: item["last_modified"],
                reverse=True,
            )
            if key["completed_date"] is None
        ]

    def get_import_session(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        record = self._get_session_record(principal_id, context_id, import_session_id)
        if not record:
            return None
        return _make_user_facing_session_data(record)

    def _get_session_record(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        keys: _ImportTableKeys = {
            _PRINCIPAL_ID_NAME: _build_principal_id_string(principal_id, context_id),
            _SESSION_KEY_NAME: f"{_IMPORT_SESSION_KEY_PREFIX}{import_session_id}",
        }
        return self._handle.read_typed(keys, _SessionRecord)

    def get_imported_posts_from_session(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        posts = self._get_imported_posts_from_session(
            principal_id, context_id, import_session_id
        )
        return _remove_table_keys_from_post_stubs(posts)

    def _get_imported_posts_from_session(
        self, principal_id: str, context_id: str, import_session_id: str
    ) -> list[CsvCreatePostRequestWithKeys]:
        session_info = self._get_session_record(
            principal_id, context_id, import_session_id
        )
        if not session_info:
            return []
        query = QueryArgsBuilder(
            _build_principal_id_key(principal_id, context_id)
        ).between_many(
            _SESSION_KEY_NAME,
            _make_ranges(int(session_info["post_count"]), 200, 1),
            f"post_{import_session_id}_",
        )
        posts = list(
            self._handle.query_all_parallel(query, task_name="GetImportedPosts")
        )
        logger.warning("Got %d posts", len(posts))
        return cast(list[CsvCreatePostRequestWithKeys], posts)

    def get_pending_post(
        self, principal_id: str, context_id: str, import_session_id: str, index: int
    ):
        result = self._handle.read(
            _build_principal_id_key(principal_id, context_id),
            _build_pending_post_key(import_session_id, index),
        )
        result = cast(CsvCreatePostRequestWithKeys, result)
        return _remove_table_keys_from_post_stubs([result])[0]

    def get_pending_posts(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        indices: list[int],
    ):
        results = self._handle.batch_read(
            [
                {
                    _PRINCIPAL_ID_NAME: _build_principal_id_string(
                        principal_id, context_id
                    ),
                    _SESSION_KEY_NAME: _build_pending_post_string(
                        import_session_id, index
                    ),
                }
                for index in indices
            ]
        )
        results = cast(list[CsvCreatePostRequestWithKeys], results)
        return _remove_table_keys_from_post_stubs(results)

    def write_pending_posts(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        filename: str,
        posts: list[CsvCreatePostRequest],
    ):
        # This entry point assumes that posts have been validated syntactically and semantically in the pipeline.
        upload_date = get_iso_time_string()

        self._write_session_record(
            principal_id,
            context_id,
            import_session_id,
            len(posts),
            filename,
            upload_date,
        )
        temp_posts = _add_table_keys_to_post_stubs(
            principal_id, context_id, import_session_id, posts
        )
        self._write_pending_posts(temp_posts)

    def _write_pending_posts(self, posts: list[CsvCreatePostRequestWithKeys]):
        casted_posts = cast(list[dict[str, Any]], posts)
        self._handle.batch_write(casted_posts)

    def _write_session_record(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        post_count: int,
        filename: str,
        upload_date: str,
    ):
        record: _SessionRecord = {
            _PRINCIPAL_ID_NAME: _build_principal_id_string(principal_id, context_id),
            _SESSION_KEY_NAME: _build_import_session_string(import_session_id),
            "upload_date": upload_date,
            "completed_date": None,
            "uploaded_by": principal_id,
            "last_modified": upload_date,
            "last_edited_by": None,
            "filename": filename,
            "post_count": post_count,
        }
        self._handle.write(record)

    def delete_import_session(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        logger.debug("Getting all posts from session %s", import_session_id)
        posts = self._get_imported_posts_from_session(
            principal_id, context_id, import_session_id
        )
        logger.debug("Done getting posts from session %s", import_session_id)

        logger.debug("Starting batch delete for session %s", import_session_id)
        self._handle.batch_delete(
            [
                {
                    "principal_id": post["principal_id"],
                    "session_key": post["session_key"],
                }
                for post in posts
            ]
        )
        logger.debug("Batch delete complete for session %s", import_session_id)

        # TODO: Make sure that the session isn't completed before deleting!
        # The session is deleted afterward because _get_imported_posts_from_session looks up
        # the row
        self._handle.delete(
            _build_principal_id_key(principal_id, context_id),
            _build_import_session_key(import_session_id),
        )

    def mark_post_as_deleted(
        self, principal_id: str, context_id: str, import_session_id: str, index: int
    ):
        # TODO: Make sure that the session isn't already completed/post isn't already scheduled
        # TODO: Make sure strict update actually works
        self._handle.update(
            _build_principal_id_key(principal_id, context_id),
            _build_pending_post_key(import_session_id, index),
            {"marked_as_deleted": True},
            strict_update=True,
        )
        self._touch_session(principal_id, context_id, import_session_id)

    def mark_post_as_restored(
        self, principal_id: str, context_id: str, import_session_id: str, index: int
    ):
        # TODO: Make sure that the session isn't already completed/post isn't already scheduled
        # TODO: Make sure strict update actually works
        self._handle.update(
            _build_principal_id_key(principal_id, context_id),
            _build_pending_post_key(import_session_id, index),
            {"marked_as_deleted": False},
            strict_update=True,
        )
        self._touch_session(principal_id, context_id, import_session_id)

    def mark_post_as_scheduled(
        self, principal_id: str, context_id: str, import_session_id: str, index: int
    ):
        # TODO: Make sure that the session isn't already completed
        # TODO: Make sure strict update actually works
        self._handle.update(
            _build_principal_id_key(principal_id, context_id),
            _build_pending_post_key(import_session_id, index),
            {"marked_as_scheduled": True},
            strict_update=True,
        )
        self._touch_session(principal_id, context_id, import_session_id)

    def update_post(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        index: int,
        new_post: CreatePostRequest,
    ):
        # TODO: Make sure post isn't already scheduled
        self._handle.update(
            _build_principal_id_key(principal_id, context_id),
            _build_pending_post_key(import_session_id, index),
            {**new_post, "errors": None, "edited_after_upload": True},
        )
        self._touch_session(principal_id, context_id, import_session_id)

    def complete_import_session(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
    ):
        # Completing the session record is good enough. The TTL on the associated temporary items will eventually
        # clear them out automatically.
        self._handle.update_if(
            _build_principal_id_key(principal_id, context_id),
            _build_import_session_key(import_session_id),
            {"completed_date": get_iso_time_string()},
            EqExpression("completed_date", None),
        )

    def _touch_session(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        # TODO: Also update "last_edited_by"
        self._handle.update_if(
            _build_principal_id_key(principal_id, context_id),
            _build_import_session_key(import_session_id),
            {"last_modified": get_iso_time_string()},
            EqExpression("completed_date", None),
        )


def _add_table_keys_to_post_stubs(
    principal_id: str,
    context_id: str,
    import_session_id: str,
    posts: list[CsvCreatePostRequest],
) -> list[CsvCreatePostRequestWithKeys]:

    for post in posts:
        post_with_keys = cast(CsvCreatePostRequestWithKeys, post)
        post_with_keys[_PRINCIPAL_ID_NAME] = _build_principal_id_string(
            principal_id, context_id
        )
        post_with_keys[_SESSION_KEY_NAME] = _build_pending_post_string(
            import_session_id, int(post["csv_index"])
        )
    new_posts = cast(list[CsvCreatePostRequestWithKeys], posts)
    return new_posts


def _remove_table_keys_from_post_stubs(posts: list[CsvCreatePostRequestWithKeys]):
    casted_posts = cast(list[dict[str, Any]], posts)
    for post in casted_posts:
        del post[_SESSION_KEY_NAME]
        del post[_PRINCIPAL_ID_NAME]

    return cast(list[CsvCreatePostRequest], casted_posts)


def _build_principal_id_key(principal_id: str, context_id: str) -> DynamoKey:
    return {
        "name": _PRINCIPAL_ID_NAME,
        "value": _build_principal_id_string(principal_id, context_id),
    }


def _build_principal_id_string(principal_id: str, context_id: str):
    return f"{principal_id}_{context_id}"


def _build_import_session_key(import_session_id: str) -> DynamoKey:
    return {
        "name": _SESSION_KEY_NAME,
        "value": _build_import_session_string(import_session_id),
    }


def _build_import_session_string(import_session_id: str):
    return f"{_IMPORT_SESSION_KEY_PREFIX}{import_session_id}"


def _build_pending_post_key(import_session_id: str, index: int) -> DynamoKey:
    return {
        "name": _SESSION_KEY_NAME,
        "value": _build_pending_post_string(import_session_id, index),
    }


def _build_pending_post_string(import_session_id: str, index: int):
    if index >= 10_000:
        raise PreconditionError("Shouldn't have more than 9,999 rows")
    return f"post_{import_session_id}_{index:04}"


def _make_user_facing_session_data(record: _SessionRecord) -> _UserVisibleSessionRecord:
    return {
        "import_id": record[_SESSION_KEY_NAME].split("_")[-1],
        "from_filename": record["filename"],
        "upload_date": record["upload_date"],
        "last_modified": record["last_modified"],
    }


def _make_ranges(total: int, chunk_size: int, starts_with: int = 0):
    chunk_count = total // chunk_size
    remainder = total % chunk_size

    chunks: list[tuple[str, str]] = []

    for i in range(chunk_count):
        min = (i * chunk_size) + starts_with
        max = min + chunk_size - 1
        chunks.append((f"{min:04}", f"{max:04}"))

    if remainder:
        min = (chunk_size * chunk_count) + starts_with
        max = min + remainder - 1
        chunks.append((f"{min:04}", f"{max:04}"))

    return chunks
