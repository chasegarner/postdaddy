import logging
from time import time
from typing import Optional, TypedDict, cast
import uuid

import boto3
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_ses import SESClient

from shared.dynamo import DynamoAdapter
from shared.error import ConflictError, InvalidInputError, PreconditionError
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


logger = logging.getLogger(__name__)

SECONDS_IN_A_DAY = 86_400
THREE_MINUTES_IN_SECONDS = 60 * 3


class EmailConfirmRecord(TypedDict):
    auth_id: str
    confirmation_id: str
    time_last_sent: str


class EmailChangeRecord(TypedDict):
    auth_id: str
    ttl: int
    confirmation_id: str
    new_email: str


class EmailUpdater:
    def __init__(self, table_name: str, user_pool_id: str, domain_name: str):
        self._user_pool_id = user_pool_id
        self._domain_name = domain_name
        self._table_adapter = DynamoAdapter(table_name)
        self._user_adapter: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore

    def send_confirm_email_message(self, user_id: str, email_address: str):
        record: EmailConfirmRecord = {
            "auth_id": user_id,
            "confirmation_id": str(uuid.uuid4()),
            "time_last_sent": get_iso_time_string(),
        }
        self._table_adapter.write(record)
        client: SESClient = boto3.client("ses")  # type: ignore
        try:
            client.send_email(
                Source=f"no-reply@{self._domain_name}",
                Destination={"ToAddresses": [email_address]},
                Message={
                    "Subject": {
                        "Data": "Verify Email Address - Agent for Reddit",
                        "Charset": "utf-8",
                    },
                    "Body": {
                        "Text": {
                            "Data": f"Hello Agent user!\n\nClick this link to verify your email address: https://app.{self._domain_name}/email/confirm?code={record['confirmation_id']}",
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

    def resend_confirm_email_message(self, user_id: str, email: str):
        current_record = self._get_email_verification_record(user_id)
        if not current_record:
            return
        time_last_sent = get_datetime_from_iso_string(current_record["time_last_sent"])
        if (now() - time_last_sent).total_seconds() < THREE_MINUTES_IN_SECONDS:
            return
        self.send_confirm_email_message(user_id, email)

    def update_email_address(
        self,
        user_id: str,
        updated_email: str,
        last_email: str,
        previous_email_verified: bool,
    ):
        if updated_email == last_email:
            return
        if not self._verify_email_available(updated_email):
            raise ConflictError("Cannot update to specified email address")
        if previous_email_verified:
            return self._write_temporary_change_record(user_id, updated_email)
        return self._update_email_unverified(user_id, updated_email)

    def _update_email_unverified(self, user_id: str, updated_email: str):
        self.send_confirm_email_message(user_id, updated_email)
        self._update_registered_email_address(user_id, updated_email, verified=False)

    def _write_temporary_change_record(self, user_id: str, new_email: str):
        record: EmailChangeRecord = {
            "auth_id": user_id,
            "ttl": int(time()) + SECONDS_IN_A_DAY,
            "confirmation_id": str(uuid.uuid4()),
            "new_email": new_email,
        }
        self._table_adapter.write(record)
        client: SESClient = boto3.client("ses")  # type: ignore
        try:
            client.send_email(
                Source=f"no-reply@{self._domain_name}",
                Destination={"ToAddresses": [new_email]},
                Message={
                    "Subject": {
                        "Data": "Confirm Email Change - Agent for Reddit",
                        "Charset": "utf-8",
                    },
                    "Body": {
                        "Text": {
                            "Data": f"Hello Agent user!\n\nClick this link to confirm your recent email address change: https://app.{self._domain_name}/email/confirm?code={record['confirmation_id']}",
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

    def confirm_change_record(
        self, user_id: str, confirmation_id: str, previouly_verified: bool
    ):
        if previouly_verified:
            record = self._get_temporary_change_record(user_id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            if not self._verify_email_available(record["new_email"]):
                raise ConflictError("Cannot update to specified email address")
            self._update_registered_email_address(
                record["auth_id"], record["new_email"], verified=True
            )
            self._delete_email_record(user_id)
        else:
            record = self._get_email_verification_record(user_id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            self._verify_email_address(record["auth_id"])
            self._delete_email_record(user_id)
        return True

    def _get_temporary_change_record(self, user_id: str):
        return cast(Optional[EmailChangeRecord], self._get_email_record(user_id))

    def _get_email_verification_record(self, user_id: str):
        return cast(Optional[EmailConfirmRecord], self._get_email_record(user_id))

    def _get_email_record(self, user_id: str):
        return self._table_adapter.read({"name": "auth_id", "value": user_id})

    def _delete_email_record(self, user_id: str):
        self._table_adapter.delete_with_partition_key_only(
            {"name": "auth_id", "value": user_id}
        )

    def _verify_email_available(self, email_address: str):
        response = self._user_adapter.list_users(
            UserPoolId=self._user_pool_id, Limit=1, Filter=f'email = "{email_address}"'
        )
        return len(response["Users"]) == 0

    def _update_registered_email_address(
        self, user_id: str, updated_email: str, *, verified: bool
    ):
        logger.warn(
            f'Updated email for user "{user_id}" to "{updated_email}"; verified?: {verified}'
        )
        self._user_adapter.admin_update_user_attributes(
            UserPoolId=self._user_pool_id,
            Username=user_id,
            UserAttributes=[
                {"Name": "email", "Value": updated_email},
                {"Name": "email_verified", "Value": str(verified).lower()},
            ],
        )

    def _verify_email_address(self, user_id: str):
        logger.warn(f'Updated email verified status for user "{user_id}"')
        self._user_adapter.admin_update_user_attributes(
            UserPoolId=self._user_pool_id,
            Username=user_id,
            UserAttributes=[
                {"Name": "email_verified", "Value": "true"},
            ],
        )
