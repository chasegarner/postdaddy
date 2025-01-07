from typing import Any


class ValidationError(Exception):
    def __init__(
        self, messages: dict[str, list[str]] | list[str], *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.messages = messages if isinstance(messages, dict) else {"errors": messages}


class LimitError(Exception):
    def __init__(self, explanation: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.explanation = explanation


class PermissionsError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class CursorError(Exception):
    pass


class DisallowedOperationError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class ConflictError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class PreconditionError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class InvalidInputError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class ResourceNotFoundError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class RateLimitError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class ServiceUnavaliableError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
