from typing import Any, TypeVar, cast

from trycast import trycast as tc_original  # type: ignore

T = TypeVar("T")


def trycast(type_: type[T], obj: Any) -> T | None:
    return cast(type_ | None, tc_original(type_, obj))
