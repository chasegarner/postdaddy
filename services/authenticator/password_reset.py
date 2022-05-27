from datetime import timedelta
import logging
from typing import Optional, TypedDict, cast
import uuid

import boto3
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_ses import SESClient

from shared.dynamo import DynamoAdapter
from shared.error import InvalidInputError, PreconditionError, ResourceNotFoundError
from shared.util import get_iso_time_string, now, was_at_least_x_minutes_ago_iso


logger = logging.getLogger(__name__)


class _PasswordResetRecord(TypedDict):
    confirmation_id: str
    email_address: str
    ttl: int


class _RateLimitingRecord(TypedDict):
    auth_id: str  # email address
    time_last_sent: str


class PasswordUpdater:
    def __init__(
        self,
        reset_table_name: str,
        metadata_table_name: str,
        user_pool_id: str,
        domain_name: str,
    ):
        self._user_pool_id = user_pool_id
        self._domain_name = domain_name
        self._reset_table_adapter = DynamoAdapter(reset_table_name)
        self._metadata_table_adapter = DynamoAdapter(metadata_table_name)
        self._user_client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore

    def initiate_password_reset(self, email_address: str):
        if not self._does_user_exist(email_address):
            return
        if not self._can_send_reset(email_address):
            return
        self._write_reset_metadata(email_address)
        confirmation_id = self._write_password_reset_record(email_address)
        self._send_reset_email(email_address, confirmation_id)

    def _does_user_exist(self, email_address: str):
        try:
            self._user_client.admin_get_user(
                UserPoolId=self._user_pool_id, Username=email_address
            )
        except self._user_client.exceptions.UserNotFoundException:
            return False
        return True

    def _can_send_reset(self, email_address: str):
        metadata = self._metadata_table_adapter.read(
            {"name": "auth_id", "value": f"mailreset_{email_address}"}
        )
        metadata = cast(Optional[_RateLimitingRecord], metadata)
        if not metadata:
            return True
        return was_at_least_x_minutes_ago_iso(metadata["time_last_sent"], 5)

    def _write_reset_metadata(self, email_address: str):
        metadata: _RateLimitingRecord = {
            "auth_id": f"mailreset_{email_address}",
            "time_last_sent": get_iso_time_string(),
        }
        self._metadata_table_adapter.write(metadata)

    def _send_reset_email(self, email_address: str, confirmation_id: str):
        client: SESClient = boto3.client("ses")  # type: ignore
        try:
            client.send_email(
                Source=f"no-reply@{self._domain_name}",
                Destination={"ToAddresses": [email_address]},
                Message={
                    "Subject": {
                        "Data": "Password Reset - Agent for Reddit",
                        "Charset": "utf-8",
                    },
                    "Body": {
                        "Text": {
                            "Data": f"Hello Agent user!\n\nClick this link to reset your password: https://{self._domain_name}/reset-password/confirm?code={confirmation_id}",
                            "Charset": "utf-8",
                        }
                    },
                },
            )
        except client.exceptions.MessageRejected:
            raise PreconditionError(
                "Email address is not verified; this should not happen unless the email sandbox is enabled"
            )
        except client.exceptions.ClientError:
            # TODO: Is there another error code on ClientError?
            raise InvalidInputError("Invalid email address")

    def update_user_password_from_reset(self, confirmation_id: str, new_password: str):
        reset_record = self.get_password_reset_record(confirmation_id)
        self._user_client.admin_set_user_password(
            UserPoolId=self._user_pool_id,
            Username=reset_record["email_address"],
            Password=new_password,
            Permanent=True,
        )
        self._remove_password_reset_record(confirmation_id)

    def _remove_password_reset_record(self, confirmation_id: str):
        self._reset_table_adapter.delete_with_partition_key_only(
            {"name": "confirmation_id", "value": confirmation_id}
        )

    def _write_password_reset_record(self, email_address: str):
        confirmation_id = str(uuid.uuid4())
        reset_record: _PasswordResetRecord = {
            "confirmation_id": confirmation_id,
            "email_address": email_address,
            "ttl": int((now() + timedelta(hours=12)).timestamp()),
        }
        self._reset_table_adapter.write(reset_record)
        return confirmation_id

    def _get_password_change_record(self, confirmation_id: str):
        record = self._reset_table_adapter.read(
            {"name": "confirmation_id", "value": confirmation_id}
        )
        record = cast(Optional[_PasswordResetRecord], record)
        return record

    def get_password_reset_record(self, confirmation_id: str):
        reset_record = self._get_password_change_record(confirmation_id)
        if not reset_record:
            raise ResourceNotFoundError("Invalid password change ID")
        return reset_record
