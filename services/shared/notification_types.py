from typing import Literal, ReadOnly, TypedDict


class RedgifsConnectionNotificationMessage(TypedDict):
    notification_type: ReadOnly[Literal["notification/connection/redgifs"]]
    recipient_name: ReadOnly[str | None]
    recipient_email: ReadOnly[str]
    username: ReadOnly[str]
    days_until_expiration: ReadOnly[str]
    expiration_date: ReadOnly[str]
