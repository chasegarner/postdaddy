from http import HTTPStatus


class ErrorResponse(Exception):
    def __init__(
        self,
        status_code: HTTPStatus,
        message: str,
        *args: object,
        **kwargs: object,
    ) -> None:
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.message = message
