import logging
from time import time
from typing import cast

import boto3
from mypy_boto3_ses import SESClient
from typing_extensions import TypedDict

from shared.date import get_iso_time_string, was_at_least_x_minutes_ago_iso
from shared.dynamo import DynamoAdapter
from shared.email_model import EmailPayload, EmailTemplate
from shared.error import ConflictError, InvalidInputError, PreconditionError
from shared.sqs import SqsAdapter
from shared.user import User, UserManager
from shared.util import make_short_uuid

logger = logging.getLogger(__name__)

SECONDS_IN_A_DAY = 86_400
THREE_MINUTES_IN_SECONDS = 60 * 3


class EmailConfirmRecord(TypedDict):
    auth_id: str
    confirmation_id: str
    time_last_sent: str
    email_address: str


class EmailChangeRecord(TypedDict):
    auth_id: str
    ttl: int
    confirmation_id: str
    new_email: str


class EmailSender:
    def __init__(self, domain_name: str, email_queue_adapter: SqsAdapter):
        self._email_queue_adapter = email_queue_adapter
        self._client: SESClient = boto3.client("ses")  # type: ignore
        self._domain_name = domain_name

    def enqueue_email(
        self,
        *,
        template: EmailTemplate,
        recipient_email: str,
        config_set_name: str,
        recipient_name: str | None = None,
    ):
        email_payload: EmailPayload = {
            "recipient": {
                "email": recipient_email,
            },
            "configuration_set_name": config_set_name,
            "body": template,
        }
        if recipient_name is not None:
            email_payload["recipient"]["name"] = recipient_name
        self._email_queue_adapter.enqueue(email_payload)

    def send_email(
        self,
        config_set_name: str,
        to: str,
        subject: str,
        body: str,
        *,
        name: str | None = None,
    ):
        to_header = to if name is None else f"{name} <{to}>"
        try:
            self._client.send_email(
                ConfigurationSetName=config_set_name,
                Source=f"no-reply@{self._domain_name}",
                Destination={"ToAddresses": [to_header]},
                Message={
                    "Subject": {
                        "Data": f"{subject} - PostDaddy",
                        "Charset": "utf-8",
                    },
                    "Body": {
                        "Text": {
                            "Data": f"Hello PostDaddy user!\n\n{body}\n\n- The PostDaddy team",
                            "Charset": "utf-8",
                        }
                    },
                },
            )
        except self._client.exceptions.MessageRejected:
            error_message = "Email address is not verified; this should not happen unless the email sandbox is enabled"
            raise PreconditionError(error_message)
        except self._client.exceptions.ClientError:
            # TODO: Is there another error code on ClientError?
            error_message = "Invalid email address"
            raise InvalidInputError(error_message)


class EmailUpdater:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        user_manager: UserManager,
        domain_name: str,
        sender: EmailSender,
    ):
        self._domain_name = domain_name
        self._table_adapter = table_adapter
        self._sender = sender
        self._user_manager = user_manager

    def send_confirm_email_message(
        self, user_id: str, email_address: str, user_name: str | None
    ):
        email_address = email_address.strip().lower()
        confirmation_id = make_short_uuid()
        record: EmailConfirmRecord = {
            "auth_id": user_id,
            "confirmation_id": confirmation_id,
            "time_last_sent": get_iso_time_string(),
            "email_address": email_address,
        }
        self._table_adapter.write(record)
        self._sender.enqueue_email(
            template={
                "type": "confirm-email-address",
                "confirmation_id": confirmation_id,
            },
            recipient_email=email_address,
            recipient_name=user_name,
            config_set_name="ConfirmEmailAddress",
        )

    def resend_confirm_email_message(
        self, user_id: str, email: str, user_name: str | None
    ):
        email = email.strip().lower()
        current_record = self._get_email_verification_record(user_id)
        if not current_record:
            return
        if was_at_least_x_minutes_ago_iso(current_record["time_last_sent"], 3):
            self.send_confirm_email_message(user_id, email, user_name)

    def update_email_address(
        self,
        user: User,
        updated_email: str,
        last_email: str,
        *,
        previous_email_verified: bool,
    ):
        updated_email = updated_email.lower().strip()
        if updated_email == last_email:
            return None
        if not self._user_manager.is_email_address_available(updated_email):
            error_message = "Cannot update to specified email address"
            raise ConflictError(error_message)
        if previous_email_verified:
            return self._write_temporary_change_record(
                user.id, updated_email, last_email, user.name
            )
        return self._update_email_unverified(user, updated_email)

    def _update_email_unverified(self, user: User, updated_email: str):
        self.send_confirm_email_message(user.id, updated_email, user.name)
        self._user_manager.update_email_address(user, updated_email, verified=False)

    def _write_temporary_change_record(
        self, user_id: str, new_email: str, previous_email: str, name: str | None
    ):
        record: EmailChangeRecord = {
            "auth_id": user_id,
            "ttl": int(time()) + SECONDS_IN_A_DAY,
            "confirmation_id": make_short_uuid(),
            "new_email": new_email,
        }
        self._table_adapter.write(record)
        self._sender.enqueue_email(
            config_set_name="ConfirmEmailAddressChange",
            recipient_email=new_email,
            recipient_name=name,
            template={
                "type": "confirm-email-address-change",
                "confirmation_id": record["confirmation_id"],
                "previous_email": previous_email,
            },
        )

    def confirm_change_record(
        self,
        user: User,
        confirmation_id: str,
        *,
        previouly_verified: bool,
    ):
        if previouly_verified:
            record = self._get_temporary_change_record(user.id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            if not self._user_manager.is_email_address_available(record["new_email"]):
                error_message = "Cannot update to specified email address"
                raise ConflictError(error_message)
            self._user_manager.update_email_address(
                user, record["new_email"], verified=True
            )
            self._delete_email_record(user.id)
            self._sender.enqueue_email(
                config_set_name="Notification",
                recipient_email=user.email,
                recipient_name=user.name,
                template={
                    "type": "notify-email-address-changed",
                    "new_email": record["new_email"],
                },
            )
        else:
            record = self._get_email_verification_record(user.id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            self._user_manager.mark_email_address_as_verified(user)
            self._delete_email_record(user.id)
        return True

    def _get_temporary_change_record(self, user_id: str):
        return cast(EmailChangeRecord | None, self._get_email_record(user_id))

    def _get_email_verification_record(self, user_id: str):
        return cast(EmailConfirmRecord | None, self._get_email_record(user_id))

    def _get_email_record(self, user_id: str):
        return self._table_adapter.read({"name": "auth_id", "value": user_id})

    def _delete_email_record(self, user_id: str):
        self._table_adapter.delete_with_partition_key_only(
            {"name": "auth_id", "value": user_id}
        )
