from typing import Any, Optional

from shared.converter import DynamoPostConverter
from shared.dynamo import DynamoAdapter
from shared.error import CursorError
from shared.model import StandalonePost
from shared.simple_enc import decrypt_and_ub64_json, encrypt_and_b64_json


class PostScheduler:
    def __init__(
        self,
        table_name: str,
        converter: type[DynamoPostConverter] = DynamoPostConverter,
        engine: type[DynamoAdapter] = DynamoAdapter,
    ):
        self.converter = converter()
        self.engine = engine(table_name)

    def schedule_post(self, post: StandalonePost):
        self.engine.write(self.converter.to_dynamo_format(post))

    def get_post(self, app_team_id: str, sort_key: str):
        return self.engine.read(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
        )

    def get_posts(
        self,
        app_team_id: str,
        status: Optional[str],
        accounts: list[str],
        limit: int,
    ):
        if status:
            sort_key_begins_with = f"post_{status}_"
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
            **kwargs,
        }
        return self._make_get_post_query(app_team_id, query)

    def get_posts_subsequent_page(self, app_team_id: str, cursor: str):
        try:
            query = decrypt_and_ub64_json(cursor)
        except:
            raise CursorError("Invalid cursor")
        return self._make_get_post_query(app_team_id, query)

    def _make_get_post_query(self, app_team_id: str, query: Any):
        results = self.engine.query_begins_with(
            {"name": "app_team_id", "value": app_team_id}, **query
        )
        rv: Any = {"posts": results["Items"]}
        if results.get("LastEvaluatedKey") is not None:
            query["ExclusiveStartKey"] = results["LastEvaluatedKey"]
            rv["cursor"] = encrypt_and_b64_json(query)
        return rv

    def delete_post(self, app_team_id: str, content_type: str, post_id: str):
        self.engine.delete(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": f"{content_type}_{post_id}"},
        )
