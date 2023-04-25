from dataclasses import dataclass

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.uploads import UploadHandler


@dataclass
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    imgur_uploader: UploadHandler[str]
    analytics: AnalyticsManager
    subscription_manager: SubscriptionManager
