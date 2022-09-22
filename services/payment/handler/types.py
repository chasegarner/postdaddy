from typing import Optional, TypedDict


class RequestData(TypedDict):
    id: str
    idempotency_key: Optional[str]
