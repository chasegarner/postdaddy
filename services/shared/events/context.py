from dataclasses import dataclass

from shared.email import EmailSender
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.sqs import SqsAdapter


@dataclass
class RunnerContext:
    autoresponder_table_name: str
    reddit_secret: RedditSecret
    reddit_account_accessor: RedditConnectionsAccessor
    post_table_name: str
    team_table_name: str
    user_pool_id: str
    email_sender: EmailSender
    event_queue: SqsAdapter
    app_id: str
