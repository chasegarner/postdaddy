from dataclasses import dataclass

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.imgur import ImgurClient
from shared.scheduler import PostScheduler


@dataclass
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    imgur_uploader: ImgurClient
    analytics: AnalyticsManager
