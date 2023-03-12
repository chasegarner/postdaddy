from typing import TypedDict


class RequestData(TypedDict):
    id: str
    idempotency_key: str | None
