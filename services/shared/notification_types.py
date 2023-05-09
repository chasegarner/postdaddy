from typing import Literal, TypedDict


class RedgifsConnectionNotificationMessage(TypedDict):
    notification_type: Literal["notification/connection/redgifs"]
    recipient_name: str | None
    recipient_email: str
    username: str
    days_until_expiration: str
    expiration_date: str
