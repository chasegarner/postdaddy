from datetime import timedelta
import itertools
from typing import Any, Optional, TypedDict, cast

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.model import DynamoStandalonePostPartialImport
from shared.util import get_datetime_from_iso_string, get_iso_time_string


class _SessionRecord(TypedDict):
    principal_id: str
    session_key: str  # session_fileSha512 or post_fileSha512_postid
    upload_date: str
    completed_date: Optional[str]
    ttl: Optional[int]


class DynamoStandalonePostPendingImport(DynamoStandalonePostPartialImport):
    # TODO: This should take in a context ID as well, should be incorporated in the sesion key
    principal_id: str  # Actually {principal_id}_{context_id}
    ttl: int
    session_key: str


class RedditPostImporter:
    def __init__(self, import_reddit_post_table_name: str):
        self._handle = DynamoAdapter(import_reddit_post_table_name)

    def get_active_imports(self, principal_id: str, context_id: str):
        query = QueryArgsBuilder(
            {"name": "principal_id", "value": f"{principal_id}_{context_id}"}
        ).begins_with("session_key", "session_")
        active_imports = list(
            itertools.chain.from_iterable(list(self._handle.query_all(query)))
        )
        active_imports = cast(list[_SessionRecord], active_imports)
        return [
            key["session_key"].split("_")[-1]
            for key in active_imports
            if key["completed_date"] is None
        ]

    def get_imported_posts(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        query = QueryArgsBuilder(
            {"name": "principal_id", "value": f"{principal_id}_{context_id}"}
        ).begins_with("session_key", f"post_{import_session_id}_")
        posts = list(itertools.chain.from_iterable(list(self._handle.query_all(query))))
        return self._convert_posts_to_standard_format(posts)

    def is_unique_upload(self, principal_id: str, context_id: str, file_checksum: str):
        return (
            self.get_upload_record(principal_id, context_id, file_checksum) is not None
        )

    def get_upload_record(self, principal_id: str, context_id: str, file_checksum: str):
        existing_record = self._handle.read(
            {"name": "principal_id", "value": f"{principal_id}_{context_id}"},
            {"name": "session_key", "value": f"session_{file_checksum}"},
        )
        return cast(Optional[_SessionRecord], existing_record)

    def write_temporary_posts(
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
        temp_posts = self._convert_posts_to_pending_posts(
            principal_id, context_id, import_session_id, posts, ttl_date
        )
        self._write_temporary_posts(temp_posts)

    def _write_session_record(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        upload_date: str,
        ttl_date: int,
    ):
        record: _SessionRecord = {
            "principal_id": f"{principal_id}_{context_id}",
            "session_key": f"session_{import_session_id}",
            "upload_date": upload_date,
            "completed_date": None,
            "ttl": ttl_date,
        }
        self._handle.write(record)

    def _convert_posts_to_pending_posts(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
        posts: list[DynamoStandalonePostPartialImport],
        ttl_date: int,
    ) -> list[DynamoStandalonePostPendingImport]:
        for post in posts:
            post = cast(DynamoStandalonePostPendingImport, post)
            post["principal_id"] = f"{principal_id}_{context_id}"
            post["ttl"] = ttl_date
            post["session_key"] = f"post_{import_session_id}_{post['csv_index']}"
        new_posts = cast(list[DynamoStandalonePostPendingImport], posts)
        return new_posts

    def _write_temporary_posts(self, posts: list[DynamoStandalonePostPendingImport]):
        casted_posts = cast(list[dict[str, Any]], posts)
        self._handle.batch_write(casted_posts)

    # def schedule_accepted_posts(
    #     self,
    #     principal_id: str,
    #     context_id: str,
    #     import_session_id: str,
    #     accepted_posts: list[str],
    #     scheduler: PostScheduler,
    # ):
    #     posts = self._handle.batch_read(
    #         [
    #             {
    #                 "principal_id": f"{principal_id}_{context_id}",
    #                 "session_key": f"post_{import_session_id}_{post_id}",
    #             }
    #             for post_id in accepted_posts
    #         ]
    #     )

    #     posts = self._convert_posts_to_standard_format(posts)

    #     # TODO: Design oversight
    #     # scheduler.schedule_posts(posts)

    #     self._complete_session_record(principal_id, context_id, import_session_id)
    #     # I could delete all of the session posts manually, but it requires a full query, then delete
    #     # I'll just let TTL wipe all of the posts out
    #     # self._delete_temporary_posts()

    def complete_accepted_posts(
        self,
        principal_id: str,
        context_id: str,
        import_session_id: str,
    ):
        self._complete_session_record(principal_id, context_id, import_session_id)

    def _complete_session_record(
        self, principal_id: str, context_id: str, import_session_id: str
    ):
        self._handle.update(
            {"name": "principal_id", "value": f"{principal_id}_{context_id}"},
            {"name": "session_key", "value": f"session_{import_session_id}"},
            {"completed_date": get_iso_time_string(), "ttl": None},
        )

    def _convert_posts_to_standard_format(self, posts: Any):
        posts = cast(list[dict[str, Any]], posts)
        for post in posts:
            del post["ttl"]
            del post["session_key"]
            del post["principal_id"]

        return cast(list[DynamoStandalonePostPartialImport], posts)
