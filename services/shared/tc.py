from typing import Any, TypeVar

from trycast import trycast as tc_original

T = TypeVar("T")


def trycast(type_: type[T], obj: Any) -> T | None:
    return tc_original(type_, obj)
