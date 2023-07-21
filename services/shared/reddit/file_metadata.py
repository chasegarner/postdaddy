import contextlib
from decimal import Decimal
from typing import cast

from shared.content.filesystem import ContentFilesystem
from shared.events.reddit import PostInfo, PostInstance
from shared.post_model import LifecycleStatus

_DEPENDENCY_LIFECYCLE_STATUSES = frozenset(
    [LifecycleStatus.DRAFT, LifecycleStatus.SCHEDULED]
)


class RedditMetadataManager:
    def __init__(self, filesystem: ContentFilesystem):
        self._filesystem = filesystem
        self._destination_tracker = RedditPostDestinationTracker(filesystem)

    def handle_new_post(self, principal_id: str, post_info: PostInfo):
        file_id = post_info["file_id"]

        if file_id is None or file_id == "":
            return

        payload = dict(post_info)
        with contextlib.suppress(KeyError):
            del payload["file_id"]

        self._filesystem.update_file_metadata(
            principal_id,
            file_id,
            _build_content_post_record_sort_key(post_info),
            payload,
        )

        # TODO: Should I record all and just check "completed" in the filesystem?
        if post_info["lifecycle"] in _DEPENDENCY_LIFECYCLE_STATUSES:
            self._filesystem.add_post_dependency(
                principal_id, file_id, post_info["post_id"], post_info["lifecycle"]
            )

        self._destination_tracker.handle_new_post(
            principal_id, file_id, post_info["subreddit"], post_info["lifecycle"]
        )

    def handle_update_post(
        self, principal_id: str, old_info: PostInfo, new_info: PostInfo
    ):
        self.handle_deleted_post(principal_id, old_info)
        self.handle_new_post(principal_id, new_info)

    def handle_deleted_post(self, principal_id: str, post_info: PostInfo):
        file_id = post_info["file_id"]

        if file_id is None or file_id == "":
            return

        self._filesystem.delete_file_metadata(
            principal_id, file_id, _build_content_post_record_sort_key(post_info)
        )

        if post_info["lifecycle"] in _DEPENDENCY_LIFECYCLE_STATUSES:
            self._filesystem.remove_post_dependency(
                principal_id, file_id, post_info["post_id"], post_info["lifecycle"]
            )

        self._destination_tracker.handle_delete_post(
            principal_id, file_id, post_info["subreddit"], post_info["lifecycle"]
        )

    def get_all_file_post_instances(self, principal_id: str, file_id: str):
        results = self._filesystem.query_file_metadata(principal_id, file_id, "")
        return cast(list[PostInstance], results)

    def get_all_file_post_instances_for_subreddit(
        self, principal_id: str, file_id: str, subreddit: str
    ):
        results = self._filesystem.query_file_metadata(
            principal_id, file_id, _build_subreddit_prefix_key(subreddit)
        )
        return cast(list[PostInstance], results)

    def get_all_post_instances_for_subreddits(
        self, principal_id: str, file_id: str, subreddits: list[str]
    ):
        pass


def _build_content_post_record_sort_key(post_info: PostInfo):
    subreddit_name = post_info["subreddit"].lower()
    account_name = post_info["account"].lower()
    post_id = post_info["post_id"]
    return f"reddit_{subreddit_name}_{account_name}_{post_id}"


def _build_subreddit_prefix_key(subreddit_name: str):
    return f"reddit_{subreddit_name}"


class RedditPostDestinationTracker:
    def __init__(self, filesystem: ContentFilesystem):
        self._filesystem = filesystem

    def handle_new_post(
        self,
        principal_id: str,
        file_id: str,
        subreddit: str,
        lifecycle_status: LifecycleStatus,
    ):
        self._filesystem.increment_file_metadata(
            principal_id, file_id, self._make_metadata_key(subreddit), lifecycle_status
        )

    def handle_delete_post(
        self,
        principal_id: str,
        file_id: str,
        subreddit: str,
        lifecycle_status: LifecycleStatus,
    ):
        self._filesystem.decrement_file_metadata(
            principal_id, file_id, self._make_metadata_key(subreddit), lifecycle_status
        )

    def matches_subreddit(
        self,
        principal_id: str,
        file_id: str,
        subreddit: str,
        lifecycle_status: LifecycleStatus,
    ):
        metadata = cast(
            dict[LifecycleStatus, int | Decimal] | None,
            self._filesystem.get_file_metadata(
                principal_id, file_id, self._make_metadata_key(subreddit)
            ),
        )

        if metadata is None:
            return False

        destination_count = metadata.get(lifecycle_status, 0)

        return destination_count > 0

    def _make_metadata_key(self, subreddit: str):
        return f"reddit_destination_{subreddit.lower()}"
