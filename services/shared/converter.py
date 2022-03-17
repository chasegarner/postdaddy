import dataclasses

from .model import StandalonePost


class DynamoPostConverter:
    def __init__(self):
        pass

    def to_dynamo_format(self, post: StandalonePost):
        row = dataclasses.asdict(post)
        row["app_team_id"] = post.app_team_id
        row["sort_key"] = post.sort_key
        row["composite_key"] = post.composite_key
        return row

    def to_json_format(self, post: StandalonePost):
        pass
