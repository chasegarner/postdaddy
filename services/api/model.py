from typing import Generic, Literal, TypeVar

from msgspec import Struct

T = TypeVar("T")


class SuccessResponse(Struct, Generic[T], frozen=True):
    status: Literal["success"] = "success"
    data: T | None = None
