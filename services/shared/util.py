from collections.abc import Callable
import decimal
from hashlib import md5
from typing import Any, TypeVar
import uuid

import shortuuid


def is_none_or_empty_string(value: Any):
    return value is None or value == ""


# AWS types wrapped by boto (eg: responses from DynamoDB query) use Decimal rather than int,
# so this handler ensures that JSON created from these objects is serialized correctly
def default_type_error_handler(obj: Any):
    if isinstance(obj, decimal.Decimal):
        return int(obj)
    raise TypeError


def get_gravitar(email_address: str):
    gravitar_hash = md5(email_address.lower().encode("utf-8")).hexdigest()  # noqa: S324
    return f"https://www.gravatar.com/avatar/{gravitar_hash}?d=404&s=200"


def make_short_uuid() -> str:
    long_uuid = uuid.uuid4()
    return shortuuid.encode(long_uuid)


def make_gramatical_list(
    items: list[str], conjunction: str = "and", *, quote_items: bool = True
):
    if len(items) == 0:
        return ""

    if len(items) == 1:
        return f'"{items[0]}"' if quote_items else items[0]

    result = ""
    quote_mark = '"'

    for index, item in enumerate(items):
        if index == len(items) - 1:
            result += f'{conjunction} {quote_mark if quote_items else ""}{item}{quote_mark if quote_items else ""}'
        else:
            result += f'{quote_mark if quote_items else ""}{item}{quote_mark if quote_items else ""}'

    return result


T = TypeVar("T", covariant=False)


def chain_functions(functions: list[Callable[[T], T]]) -> Callable[[T], T]:
    def chained_function(data: T):
        for f in functions:
            data = f(data)
        return data

    return chained_function
