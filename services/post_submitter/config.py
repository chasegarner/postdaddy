from typing import Final, ReadOnly, TypedDict


class _RedditPostSubmissionServiceSuspensionDetectionConfig(TypedDict):
    enabled: ReadOnly[bool]


class RedditPostSubmissionServiceConfig(TypedDict):
    suspension_detection: ReadOnly[
        _RedditPostSubmissionServiceSuspensionDetectionConfig
    ]


DEFAULT_CONFIG: Final[RedditPostSubmissionServiceConfig] = {
    "suspension_detection": {
        "enabled": False,
    }
}
