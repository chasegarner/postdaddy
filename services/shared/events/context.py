from dataclasses import dataclass
from functools import cached_property

from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.content.uc_types import UcKeys
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.event_manager import EventManager
from shared.reddit.authorization import RedditConnectionsAccessor
from shared.reddit.client import RedditClient, RedditSecret
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.scheduler import PostScheduler
from shared.teams import TeamManager
from shared.thirdparty.redgifs.authorizer import (
    RedgifsAuthorizer,
    RedgifsConnectionsAccessor,
    RedgifsSecret,
)
from shared.usage import UsageReaggregator
from shared.user import NativeUserManager


@dataclass(frozen=True)
class RunnerContext:
    reddit_secret: RedditSecret
    redgifs_secret: RedgifsSecret
    social_accounts_adapter: DynamoAdapter
    post_table_name: str
    post_table_index_name: str
    team_table_name: str
    users_table_name: str
    email_sender: EmailSender
    event_manager: EventManager
    import_reddit_post_table_name: str
    uc_secret: UcKeys
    content_filesystem_table_name: str
    subreddit_manager_table_name: str
    filter_tracker_table_name: str
    base_api_endpoint: str
    usage_table_name: str

    @cached_property
    def reddit_connections_accessor(self):
        return RedditConnectionsAccessor(
            reddit_table_adapter=self.social_accounts_adapter,
            base_api_endpoint=self.base_api_endpoint,
            reddit_secret=self.reddit_secret,
            reddit_client=RedditClient(self.reddit_secret),
        )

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
            NativeUserManager(DynamoAdapter(self.users_table_name)),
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

    @cached_property
    def redgifs_connections_accessor(self):
        authorizer = RedgifsAuthorizer(
            redgifs_secret=self.redgifs_secret,
            own_base_api_endpoint=self.base_api_endpoint,
        )
        return RedgifsConnectionsAccessor(
            social_accounts_table_adapter=self.social_accounts_adapter,
            authorizer=authorizer,
        )

    @cached_property
    def post_scheduler(self):
        return PostScheduler(
            DynamoAdapter(self.post_table_name), self.post_table_index_name
        )

    @cached_property
    def usage_reaggregator(self):
        return UsageReaggregator(
            DynamoAdapter(self.usage_table_name), self.post_scheduler
        )
