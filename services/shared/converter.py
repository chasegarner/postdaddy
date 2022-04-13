from .model import DynamoStandalonePost, StandalonePost


class DynamoPostConverter:
    def __init__(self):
        pass

    def to_dynamo_format(self, post: StandalonePost) -> DynamoStandalonePost:
        return {
            "app_team_id": post.app_team_id,
            "sort_key": post.sort_key,
            "composite_key": post.composite_key,
            "scheduled_date": post.scheduled_date,
            "fire_date": post.scheduled_date,
            "date_updated": post.date_updated,
            "created_by": post.created_by,
            "status": post.status,
            "team_id": post.team_id,
            "context_id": post.context_id if post.context_id else "PERSONAL",
            "last_updated_by": post.last_updated_by,
            "date_created": post.date_created,
            "posted_date": post.posted_date,
            "app_id": post.app_id,
            "account": post.account,
            "id": post.id,
            "type": post.TYPE,
            "contents": {
                "spoilers": post.contents.spoilers,
                "original_content": post.contents.original_content,
                "nsfw": post.contents.nsfw,
                "link": post.contents.link,
                "flair": post.contents.flair,
                "title": post.contents.title,
                "content": post.contents.content,
                "subreddit": post.contents.subreddit,
                "send_replies_to_inbox": post.contents.send_replies_to_inbox,
            },
        }

    def to_json_format(self, post: StandalonePost):
        pass
