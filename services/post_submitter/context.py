from dataclasses import dataclass

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.scheduler import PostScheduler


@dataclass
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    analytics: AnalyticsManager
