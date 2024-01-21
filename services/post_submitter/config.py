from typing import TypedDict


class _RedditPostSubmissionServiceSuspensionDetectionConfig(TypedDict):
    enabled: bool


class RedditPostSubmissionServiceConfig(TypedDict):
    suspension_detection: _RedditPostSubmissionServiceSuspensionDetectionConfig


DEFAULT_CONFIG: RedditPostSubmissionServiceConfig = {
    "suspension_detection": {
        "enabled": False,
    }
}
