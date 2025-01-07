from typing import ReadOnly, TypedDict


class _RedditPostSubmissionServiceSuspensionDetectionConfig(TypedDict):
    enabled: ReadOnly[bool]


class RedditPostSubmissionServiceConfig(TypedDict):
    suspension_detection: ReadOnly[
        _RedditPostSubmissionServiceSuspensionDetectionConfig
    ]


DEFAULT_CONFIG: RedditPostSubmissionServiceConfig = {
    "suspension_detection": {
        "enabled": False,
    }
}
