from dataclasses import dataclass

from post_submitter.imgur import Imgur
from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.scheduler import PostScheduler


@dataclass
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    imgur_uploader: Imgur
    analytics: AnalyticsManager
