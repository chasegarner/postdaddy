from dataclasses import dataclass
from functools import cached_property

from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.content.uc_types import UcKeys
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.event_manager import EventManager
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.teams import TeamManager
from shared.user import UserPool


@dataclass
class RunnerContext:
    reddit_secret: RedditSecret
    reddit_account_accessor: RedditConnectionsAccessor
    post_table_name: str
    team_table_name: str
    user_pool_id: str
    email_sender: EmailSender
    event_manager: EventManager
    import_reddit_post_table_name: str
    uc_secret: UcKeys
    content_filesystem_table_name: str
    subreddit_manager_table_name: str
    filter_tracker_table_name: str

    @cached_property
    def content_filesystem(self):
        return ContentFilesystem(
            DynamoAdapter(self.content_filesystem_table_name),
            self.tag_manager,
            self.event_manager,
        )

    @cached_property
    def tag_manager(self):
        return TagManager(DynamoAdapter(self.content_filesystem_table_name))

    @cached_property
    def team_manager(self):
        return TeamManager(
            DynamoAdapter(self.team_table_name),
            UserPool(self.user_pool_id),
            self.event_manager,
        )

    @cached_property
    def account_filter_tracker(self):
        return CategoryFilterTracker(
            DynamoAdapter(self.filter_tracker_table_name), "user"
        )

    @cached_property
    def subreddit_filter_tracker(self):
        return CategoryFilterTracker(
            DynamoAdapter(self.filter_tracker_table_name), "subreddit"
        )
