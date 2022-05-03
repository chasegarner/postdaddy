import logging
from time import time
from typing import Optional, TypedDict, cast
import uuid

import boto3
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_ses import SESClient

from shared.dynamo import DynamoAdapter
from shared.error import ConflictError


logger = logging.getLogger(__name__)

SECONDS_IN_A_DAY = 86_400


class EmailChangeRecord(TypedDict):
    auth_id: str
    ttl: int
    user_id: str
    new_email: str


class EmailUpdater:
    def __init__(self, table_name: str, user_pool_id: str, domain_name: str):
        self._user_pool_id = user_pool_id
        self._domain_name = domain_name
        self._table_adapter = DynamoAdapter(table_name)
        self._user_adapter: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore

    def write_temporary_change_record(self, user_id: str, new_email: str):
        if not self._validate_email_available(new_email):
            raise ConflictError("Cannot update to specified email address")
        record: EmailChangeRecord = {
            "auth_id": str(uuid.uuid4()),
            "ttl": int(time()) + SECONDS_IN_A_DAY,
            "user_id": user_id,
            "new_email": new_email,
        }
        self._table_adapter.write(record)
        client: SESClient = boto3.client("ses")  # type: ignore
        client.send_email(
            Source=f"no-reply@{self._domain_name}",
            Destination={"ToAddresses": [new_email]},
            Message={
                "Subject": {"Data": "Confirm Email Change", "Charset": "utf-8"},
                "Body": {
                    "Text": {
                        "Data": f"Hello Agent user!\n\nClick this link to confirm your recent email address change: https://api.{self._domain_name}/v1/user/interactive/confirm-email-update?request={record['auth_id']}",
                        "Charset": "utf-8",
                    }
                },
            },
        )

    def confirm_change_record(self, auth_id: str):
        record = self._get_temporary_change_record(auth_id)
        if not record:
            return
        if not self._validate_email_available(record["new_email"]):
            raise ConflictError("Cannot update to specified email address")
        self._update_email_address_attribute(record["user_id"], record["new_email"])
        self._delete_temporary_change_record(auth_id)

    def _get_temporary_change_record(self, auth_id: str):
        record = self._table_adapter.read({"name": "auth_id", "value": auth_id})
        return cast(Optional[EmailChangeRecord], record)

    def _delete_temporary_change_record(self, auth_id: str):
        self._table_adapter.delete_with_partition_key_only(
            {"name": "auth_id", "value": auth_id}
        )

    def _validate_email_available(self, email_address: str):
        response = self._user_adapter.list_users(
            UserPoolId=self._user_pool_id, Limit=1, Filter=f'email = "{email_address}"'
        )
        return len(response["Users"]) == 0

    def _update_email_address_attribute(self, user_id: str, new_email: str):
        logger.warn(f'Updated email for user "{user_id}" to {new_email}')
        self._user_adapter.admin_update_user_attributes(
            UserPoolId=self._user_pool_id,
            Username=user_id,
            UserAttributes=[
                {"Name": "email", "Value": new_email},
                {"Name": "email_verified", "Value": "true"},
            ],
        )
