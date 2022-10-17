from datetime import timedelta
from decimal import Decimal
from typing import Any, Optional, TypeVar, TypedDict, Union, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.model import DynamoStandalonePostPartialImport
from shared.util import get_datetime_from_iso_string, get_iso_time_string


_PRINCIPAL_ID_NAME = "principal_id"
_SESSION_KEY_NAME = "session_key"
_IMPORT_SESSION_KEY_PREFIX = "session_"


class _ImportTableKeys(TypedDict):
    principal_id: str  # {principal_id}_{context_id}
    session_key: str


class _SessionRecord(_ImportTableKeys):
    # session_key: session_<file_checksum>
    upload_date: str
    completed_date: Optional[str]
    ttl: Optional[Union[int, Decimal]]


class DynamoStandalonePostPendingImport(
    _ImportTableKeys, DynamoStandalonePostPartialImport
):
    # session_key: post_<file-checksum>_<post-id>
    ttl: int


T = TypeVar("T")


class RedditPostImporter:
    def __init__(self, post_table_adapter: DynamoAdapter):
        self._handle = post_table_adapter

    def get_all_active_import_sessions(self, principal_id: str, context_id: str):
        query = QueryArgsBuilder(
            _build_principal_id_key(principal_id, context_id)
        ).begins_with(_SESSION_KEY_NAME, _IMPORT_SESSION_KEY_PREFIX)
        active_imports = list(self._handle.query_all(query))
        active_imports = cast(list[_SessionRecord], active_imports)
        return [
            key[_SESSION_KEY_NAME].split("_")[-1]
            for key in active_imports
            if key["completed_date"] is None
        ]

    def get_import_session(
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
        query = QueryArgsBuilder(
            _build_principal_id_key(principal_id, context_id)
        ).begins_with(_SESSION_KEY_NAME, f"post_{import_session_id}_")
        posts = list(self._handle.query_all(query))
        return _remove_table_keys_from_post_stubs(posts)

    def get_pending_post(
        self, principal_id: str, context_id: str, import_session_id: str, index: int
    ):
        keys: _ImportTableKeys = {
            _PRINCIPAL_ID_NAME: _build_principal_id_string(principal_id, context_id),
            _SESSION_KEY_NAME: _build_pending_post_key(import_session_id, index),
        }
        return self._handle.read_typed(keys, DynamoStandalonePostPendingImport)

    def write_pending_posts(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        posts: list[DynamoStandalonePostPartialImport],
    ):
        # This entry point assumes that posts have been validated syntactically and semantically in the pipeline.
        upload_date = get_iso_time_string()
        ttl_date = int(
            (get_datetime_from_iso_string(upload_date) + timedelta(hours=6)).timestamp()
        )

        self._write_session_record(
            principal_id, context_id, import_session_id, upload_date, ttl_date
        )
        temp_posts = _add_table_keys_to_post_stubs(
            principal_id, context_id, import_session_id, posts, ttl_date
        )
        self._write_pending_posts(temp_posts)

    def _write_pending_posts(self, posts: list[DynamoStandalonePostPendingImport]):
        casted_posts = cast(list[dict[str, Any]], posts)
        self._handle.batch_write(casted_posts)

    def _write_session_record(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        upload_date: str,
        ttl_date: int,
    ):
        record: _SessionRecord = {
            _PRINCIPAL_ID_NAME: _build_principal_id_string(principal_id, context_id),
            _SESSION_KEY_NAME: _build_import_session_string(import_session_id),
            "upload_date": upload_date,
            "completed_date": None,
            "ttl": ttl_date,
        }
        self._handle.write(record)

    def complete_import_session(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
    ):
        # Completing the session record is good enough. The TTL on the associated temporary items will eventually
        # clear them out automatically.
        self._complete_session_record(principal_id, context_id, import_session_id)

    def _complete_session_record(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        self._handle.update(
            _build_principal_id_key(principal_id, context_id),
            _build_import_session_key(import_session_id),
            {"completed_date": get_iso_time_string(), "ttl": None},
        )


def _add_table_keys_to_post_stubs(
    principal_id: str,
    context_id: str,
    import_session_id: str,
    posts: list[DynamoStandalonePostPartialImport],
    ttl_date: int,
) -> list[DynamoStandalonePostPendingImport]:
    for post in posts:
        post = cast(DynamoStandalonePostPendingImport, post)
        post[_PRINCIPAL_ID_NAME] = _build_principal_id_string(principal_id, context_id)
        post["ttl"] = ttl_date
        post[_SESSION_KEY_NAME] = _build_pending_post_key(
            import_session_id, post["csv_index"]
        )
    new_posts = cast(list[DynamoStandalonePostPendingImport], posts)
    return new_posts


def _remove_table_keys_from_post_stubs(posts: Any):
    posts = cast(list[dict[str, Any]], posts)
    for post in posts:
        del post["ttl"]
        del post[_SESSION_KEY_NAME]
        del post[_PRINCIPAL_ID_NAME]

    return cast(list[DynamoStandalonePostPartialImport], posts)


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


def _build_pending_post_key(import_session_id: str, index: int):
    return f"post_{import_session_id}_{index}"
