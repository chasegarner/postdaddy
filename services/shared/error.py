from http import HTTPStatus
from typing import Any, Union


class ErrorResponse(Exception):
    def __init__(
        self,
        status_code: HTTPStatus,
        message: Union[str, list[str], dict[str, Any]],
        *args: object,
        **kwargs: object,
    ) -> None:
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.message = message


class ValidationError(Exception):
    def __init__(
        self, messages: Union[str, list[str], dict[str, Any]], *args: Any, **kwargs: Any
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
