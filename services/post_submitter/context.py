from dataclasses import dataclass

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.scheduler import PostScheduler
from shared.thirdparty.imgur import ImgurClient


@dataclass
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    imgur_uploader: ImgurClient
    analytics: AnalyticsManager
