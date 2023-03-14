from typing import Any


class ValidationError(Exception):
    def __init__(
        self, messages: str | list[str] | dict[str, Any], *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.messages = messages


class LimitError(Exception):
    def __init__(
        self, explanation: str, caused_by_expiry: bool, *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.explanation = explanation
        self.caused_by_expiry = caused_by_expiry


class PermissionsError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class CursorError(Exception):
    pass


class DisallowedOperationError(Exception):
    pass


class ConflictError(Exception):
    pass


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
