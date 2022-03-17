from typing import Optional

from shared.converter import DynamoPostConverter
from shared.dynamo import DynamoAdapter
from shared.model import StandalonePost
from shared.user import User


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
        last_key: Optional[dict[str, str]],
    ):
        if status:
            sort_key_begins_with = f"post_{status}_"
        else:
            sort_key_begins_with = "post_"
        if accounts:
            kwargs = {
                "filter": {
                    "condition": "OR",
                    "property_name": "contents.account",
                    "values": accounts,
                }
            }
        else:
            kwargs = {}
        return self.engine.query_begins_with(
            {"name": "app_team_id", "value": app_team_id},
            sort_key_name="composite_key",
            sort_key_begins_with=sort_key_begins_with,
            limit=limit,
            last_key=last_key,
            index_name="GroupLookupIndex",
            **kwargs,
        )

    def delete_post(self, user: User, content_type: str, uuid: str):
        self.engine.delete(
            {"name": "app_team_id", "value": user.app_team_id},
            {"name": "sort_key", "value": f"{content_type}_{uuid}"},
        )
