from typing import Generic, Literal, TypeVar

from litestar import Response
from msgspec import Struct

T = TypeVar("T")


class SuccessResponse(Struct, Generic[T], frozen=True):
    status: Literal["success"] = "success"
    data: T | None = None


Success = SuccessResponse[T] | Response[SuccessResponse[T]]


# def success(*, data: T | None = None, status_code: int | None = None):
#     return Response(
#         SuccessResponse(data=data), status_code=status_code or HTTPStatus.OK
#     )
