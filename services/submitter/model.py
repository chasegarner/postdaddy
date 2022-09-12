from typing import Any


class NonRetryableError(Exception):
    def __init__(self, reason: str, send_to_dlq: bool, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
        self.send_to_dlq = send_to_dlq
