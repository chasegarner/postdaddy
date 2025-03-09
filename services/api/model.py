from typing import Generic, Literal, TypeAlias, TypeVar

from litestar import Response
from msgspec import Struct

T = TypeVar("T")


class SuccessResponse(Struct, Generic[T], frozen=True):
    status: Literal["success"] = "success"
    data: T | None = None


Success: TypeAlias = SuccessResponse[T] | Response[SuccessResponse[T]]
