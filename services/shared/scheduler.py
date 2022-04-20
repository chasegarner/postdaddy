from typing import Any, Literal, Optional, TypedDict, cast

from shared.dynamo import DynamoAdapter
from shared.error import CursorError, DisallowedOperationError, ValidationError
from shared.model import DynamoStandalonePost, PostStatus, StandalonePost
from shared.simple_enc import decrypt_and_ub64_json, encrypt_and_b64_json


class _AllPostsBase(TypedDict, total=False):
    cursor: str


class AllPosts(_AllPostsBase):
    posts: list[DynamoStandalonePost]


class PostScheduler:
    def __init__(
        self,
        table_name: str,
        enc_key: Optional[str] = None,
        engine: type[DynamoAdapter] = DynamoAdapter,
    ):
        self._engine = engine(table_name)
        self._enc_key = enc_key.encode("ascii") if enc_key else None

    def schedule_post(self, post: StandalonePost):
        self._engine.write(post.as_dict())

    def update_post_as_user(self, post: StandalonePost):
        # Ensure existing post exists
        # TODO: This should probably happen higher in the stack
        existing_post = self.get_post(post.app_team_id, post.sort_key)
        if not existing_post:
            raise ValidationError("Post with update request does not exist")

        # Ensure existing post isn't already completed.
        # TODO: this should be moved to "update" as a condition expression, but that's
        # complicated atm.
        if existing_post["status"] == PostStatus.SUCCESS:
            raise DisallowedOperationError("Cannot modify a completed post")

        updated_content = cast(dict[str, Any], post.as_dict())
        del updated_content["date_created"]
        del updated_content["created_by"]

        # We can skip recomputing composite_key here since it's been recomputed in its base form
        return self._update_post_internal(
            post.app_team_id, post.sort_key, updated_content
        )

    def _update_post_internal(
        self, app_team_id: str, sort_key: str, values_to_update: dict[str, Any]
    ):
        self._engine.update(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
            values_to_update,
            strict_update=True,
        )

    def get_post(self, app_team_id: str, sort_key: str):
        post = self._engine.read(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
        )
        return cast(Optional[DynamoStandalonePost], post)

    def _update_post_status(
        self,
        app_team_id: str,
        sort_key: str,
        status: str,
        additional_values: dict[str, Any],
    ):
        row = self.get_post(app_team_id, sort_key)

        if not row:
            raise RuntimeError(
                "Internal logic error. Post to mark as succeeded was not found."
            )

        values_to_update = {
            "status": status,
            "composite_key": row["composite_key"].replace(row["status"], status),
            **additional_values,
        }

        return self._update_post_internal(app_team_id, sort_key, values_to_update)

    def get_posts(
        self,
        app_team_id: str,
        status: Optional[str],
        accounts: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
    ):
        if status:
            sort_key_begins_with = f"post_{status.upper()}_"
        else:
            sort_key_begins_with = "post_"
        if accounts:
            kwargs = {
                "filter": {
                    "condition": "OR",
                    "property_name": "account",
                    "values": accounts,
                }
            }
        else:
            kwargs = {}
        query = {
            "sort_key_name": "composite_key",
            "sort_key_begins_with": sort_key_begins_with,
            "limit": limit,
            "index_name": "GroupLookupIndex",
            "ascending": order == "ascending",
            **kwargs,
        }
        return self._make_get_post_query(app_team_id, query)

    def get_posts_subsequent_page(self, app_team_id: str, cursor: str):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor encryption key was not defined.")
        try:
            query = decrypt_and_ub64_json(cursor, self._enc_key)
        except:
            raise CursorError("Invalid cursor")
        return self._make_get_post_query(app_team_id, query)

    def _make_get_post_query(self, app_team_id: str, query: Any):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor encryption key was not defined.")
        results = self._engine.query_begins_with(
            {"name": "app_team_id", "value": app_team_id}, **query
        )
        rv: AllPosts = {"posts": cast(list[DynamoStandalonePost], results["Items"])}
        if results.get("LastEvaluatedKey") is not None:
            query["ExclusiveStartKey"] = results["LastEvaluatedKey"]
            rv["cursor"] = encrypt_and_b64_json(query, self._enc_key)
        return rv

    def delete_post(self, app_team_id: str, post_id: str):
        self._engine.delete(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": post_id},
        )

    def mark_post_as_succeeded(self, app_team_id: str, sort_key: str, posted_date: str):
        return self._update_post_status(
            app_team_id, sort_key, PostStatus.SUCCESS, {"posted_date": posted_date}
        )

    def mark_post_as_failed(self, app_team_id: str, sort_key: str, reason: str):
        return self._update_post_status(
            app_team_id, sort_key, PostStatus.ERROR, {"reason": reason}
        )
