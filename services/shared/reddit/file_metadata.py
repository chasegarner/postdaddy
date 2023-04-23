import contextlib
from typing import cast

from shared.content.filesystem import ContentFilesystem
from shared.events.reddit import PostInfo, PostInstance


class RedditMetadataManager:
    def __init__(self, filesystem: ContentFilesystem):
        self._filesystem = filesystem

    def handle_new_post(self, principal_id: str, post_info: PostInfo):
        # TODO (Launch): This comment is now incorrect, and content_id is entirely unused
        # A post is a draft if scheduled_date is None
        # A post is completed if content_id is not None
        file_id = post_info["file_id"]

        if file_id is None or file_id == "":
            return

        payload = dict(post_info)
        with contextlib.suppress(KeyError):
            del payload["file_id"]

        self._filesystem.update_file_metadata(
            principal_id, file_id, _build_sort_key(post_info), payload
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
            principal_id, file_id, _build_sort_key(post_info)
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


def _build_sort_key(post_info: PostInfo):
    subreddit_name = post_info["subreddit"].lower()
    account_name = post_info["account"].lower()
    post_id = post_info["post_id"]
    return f"reddit_{subreddit_name}_{account_name}_{post_id}"


def _build_subreddit_prefix_key(subreddit_name: str):
    return f"reddit_{subreddit_name}"
