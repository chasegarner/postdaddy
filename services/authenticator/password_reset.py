from datetime import timedelta
import logging
from typing import Final, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string, now, was_at_least_x_minutes_ago_iso
from shared.emails import EmailSender
from shared.error import ResourceNotFoundError
from shared.user import UserDoesNotExistError, UserManager
from shared.util import make_short_uuid

logger: Final = logging.getLogger(__name__)


class _PasswordResetRecord(TypedDict):
    id: ReadOnly[str]
    email_address: ReadOnly[str]
    ttl: ReadOnly[int]


class _RateLimitingRecord(TypedDict):
    auth_id: ReadOnly[str]  # email address
    time_last_sent: ReadOnly[str]
    ttl: ReadOnly[int]


class PasswordUpdater:
    def __init__(
        self,
        reset_table_adapter: DynamoAdapter,
        metadata_table_adapter: DynamoAdapter,
        user_manager: UserManager,
        domain_name: str,
        email_sender: EmailSender,
    ):
        self._user_manager = user_manager
        self._domain_name = domain_name
        self._reset_table_adapter = reset_table_adapter
        self._metadata_table_adapter = metadata_table_adapter
        self._email_sender = email_sender

    def initiate_password_reset(self, email_address: str):
        try:
            user = self._user_manager.get_user_by_email_address(email_address)
        except UserDoesNotExistError:
            return
        if user.banned:
            return
        if not self._is_within_reset_email_rate_limit(email_address):
            return
        self._write_reset_metadata(email_address)
        confirmation_id = self._write_password_reset_record(email_address)
        self._send_reset_email(email_address, confirmation_id, user.name)

    def _is_within_reset_email_rate_limit(self, email_address: str):
        metadata = self._metadata_table_adapter.read(
            {"name": "auth_id", "value": f"mailreset_{email_address}"}
        )
        metadata = cast(_RateLimitingRecord | None, metadata)
        if not metadata:
            return True
        return was_at_least_x_minutes_ago_iso(metadata["time_last_sent"], 5)

    def _write_reset_metadata(self, email_address: str):
        metadata: _RateLimitingRecord = {
            "auth_id": f"mailreset_{email_address}",
            "time_last_sent": get_iso_time_string(),
            "ttl": int((now() + timedelta(hours=1)).timestamp()),
        }
        self._metadata_table_adapter.write(metadata)

    def _send_reset_email(
        self, email_address: str, confirmation_id: str, user_name: str | None
    ):
        self._email_sender.enqueue_email(
            template={"type": "reset-password", "confirmation_id": confirmation_id},
            recipient_email=email_address,
            recipient_name=user_name,
            config_set_name="PasswordReset",
        )

    def update_user_password_from_reset(self, confirmation_id: str, new_password: str):
        reset_record = self.get_password_reset_record(confirmation_id)
        self._user_manager.update_password_by_email_address(
            reset_record["email_address"], new_password
        )
        self._remove_password_reset_record(confirmation_id)

    def _remove_password_reset_record(self, confirmation_id: str):
        self._reset_table_adapter.delete_with_partition_key_only(
            {"name": "id", "value": "reset_" + confirmation_id}
        )

    def _write_password_reset_record(self, email_address: str):
        confirmation_id = make_short_uuid()
        reset_record: _PasswordResetRecord = {
            "id": "reset_" + confirmation_id,
            "email_address": email_address,
            "ttl": int((now() + timedelta(hours=12)).timestamp()),
        }
        self._reset_table_adapter.write(reset_record)
        return confirmation_id

    def _get_password_change_record(self, confirmation_id: str):
        record = self._reset_table_adapter.read(
            {"name": "id", "value": "reset_" + confirmation_id}
        )
        return cast(_PasswordResetRecord | None, record)

    def get_password_reset_record(self, confirmation_id: str):
        reset_record = self._get_password_change_record(confirmation_id)
        if not reset_record:
            error_message = "Invalid password change ID"
            raise ResourceNotFoundError(error_message)
        return reset_record
