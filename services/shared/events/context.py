from collections.abc import Callable
from dataclasses import KW_ONLY, dataclass
from datetime import timedelta
from functools import cached_property
from typing import Any, Protocol

from shared.cognito import HighLevelCognitoClient
from shared.config import AppConfig
from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.content.uc_types import UcKeys
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.event_manager import EventManager
from shared.events.model import EventInfo, RawRecurringScheduledEvent
from shared.internal_analytics.customers import CustomerAnalyticsManager
from shared.internal_analytics.ip_resolver import IpInfoResolver
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.marketing import ActiveCampaignSecret
from shared.marketing.active_campaign import ActiveCampaignAdapter
from shared.marketing.contacts import ContactManager
from shared.metrics import use_metrics
from shared.reddit.authorization import RedditConnectionsAccessor
from shared.reddit.client import RedditClient, RedditSecret
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.scheduling.scheduler import PostScheduler
from shared.teams import TeamManager
from shared.thirdparty.redgifs.authorizer import (
    RedgifsAuthorizer,
    RedgifsConnectionsAccessor,
    RedgifsSecret,
)
from shared.usage import UsageReaggregator
from shared.user import NativeUserManager, UserManager


@dataclass(frozen=True)
class RunnerContext:
    _: KW_ONLY
    reddit_secret: RedditSecret
    redgifs_secret: RedgifsSecret
    active_campaign_secret: ActiveCampaignSecret | None
    lemonsqueezy_secret: LemonsqueezyKeys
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
    subscription_table_name: str
    base_api_endpoint: str
    usage_table_name: str
    config_getter: Callable[[], AppConfig]
    user_pool_id: str
    customer_analytics_table_name: str
    maxmind_secret: dict[str, str]
    email_marketing_enabled: bool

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
            self.native_user_manager,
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

    @cached_property
    def lemonsqueezy_adapter(self):
        return HighLevelLemonsqueezyAdapter(
            LemonsqueezyAdapter(
                api_key=self.lemonsqueezy_secret["api_key"],
                store_id=self.lemonsqueezy_secret["store_id"],
                metrics_generator=use_metrics,
            ),
            DynamoAdapter(self.subscription_table_name),
        )

    @cached_property
    def contact_manager(self):
        if self.email_marketing_enabled and self.active_campaign_secret:
            active_campaign_adapter = ActiveCampaignAdapter(
                account_name=self.active_campaign_secret["account_name"],
                api_key=self.active_campaign_secret["key"],
                metrics_generator=use_metrics,
            )
        else:
            active_campaign_adapter = None

        return ContactManager(
            active_campaign_adapter, lambda: self.config_getter()["marketing"]
        )

    @cached_property
    def native_user_manager(self):
        return NativeUserManager(DynamoAdapter(self.users_table_name))

    @cached_property
    def user_manager(self):
        return UserManager(
            self.native_user_manager,
            HighLevelCognitoClient(self.user_pool_id),
            self.event_manager,
        )

    @cached_property
    def customer_analytics_manager(self):
        return CustomerAnalyticsManager(
            DynamoAdapter(self.customer_analytics_table_name),
            IpInfoResolver(
                self.maxmind_secret["account_id"], self.maxmind_secret["license_key"]
            ),
        )


EventHandler = Callable[[RunnerContext, str, Any, EventInfo], bool]


class NextEventTimeHandler(Protocol):
    def __call__(
        self,
        runner_context: RunnerContext,
        event: RawRecurringScheduledEvent,
        *,
        event_ran: bool,
        event_result: bool | None,
    ) -> timedelta:
        ...
