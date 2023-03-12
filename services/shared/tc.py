from typing import Any, TypeVar, cast

from trycast import trycast as tc_original  # type: ignore

T = TypeVar("T")


def trycast(type: type[T], obj: Any) -> T | None:
    return cast(type | None, tc_original(type, obj))
