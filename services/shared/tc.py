from typing import Any, Optional, Type, TypeVar, cast

from trycast import trycast as tc_original  # type: ignore


T = TypeVar("T")


def trycast(type: Type[T], obj: Any) -> Optional[T]:
    return cast(Optional[type], tc_original(type, obj))
