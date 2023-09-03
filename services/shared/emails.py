import logging
from time import time
from typing import Literal, cast

import boto3
from mypy_boto3_ses import SESClient
from typing_extensions import TypedDict

from shared.dynamo import DynamoAdapter
from shared.error import ConflictError, InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.events.model import EventCore, EventType
from shared.stripe import StripeManager
from shared.user import UserManager, UserPool
from shared.util import (
    get_iso_time_string,
    make_short_uuid,
    was_at_least_x_minutes_ago_iso,
)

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


class EmailVerifiedEventPayload(TypedDict):
    email_address: str


class EmailVerifiedEvent(
    EventCore[EmailVerifiedEventPayload, Literal[EventType.CONFIRM_EMAIL]]
):
    pass


class EmailSender:
    def __init__(self, domain_name: str):
        self._client: SESClient = boto3.client("ses")  # type: ignore
        self._domain_name = domain_name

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
            raise PreconditionError(
                "Email address is not verified; this should not happen unless the email sandbox is enabled"
            )
        except self._client.exceptions.ClientError:
            # TODO: Is there another error code on ClientError?
            raise InvalidInputError("Invalid email address")


class EmailUpdater:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        user_pool: UserPool,
        domain_name: str,
        sender: EmailSender,
        user_manager: UserManager,
        stripe_manager: StripeManager,
        event_manager: EventManager | None,
    ):
        self._user_pool = user_pool
        self._domain_name = domain_name
        self._table_adapter = table_adapter
        self._sender = sender
        self._user_manager = user_manager
        self._stripe_manager = stripe_manager
        self._event_manager = event_manager

    def send_confirm_email_message(self, user_id: str, email_address: str):
        record: EmailConfirmRecord = {
            "auth_id": user_id,
            "confirmation_id": make_short_uuid(),
            "time_last_sent": get_iso_time_string(),
            "email_address": email_address,
        }
        self._table_adapter.write(record)
        self._sender.send_email(
            "ConfirmEmailAddress",
            email_address,
            "Verify Email Address",
            f"Click this link to verify your email address: https://app.{self._domain_name}/email/confirm?code={record['confirmation_id']}",
        )

    def resend_confirm_email_message(self, user_id: str, email: str):
        current_record = self._get_email_verification_record(user_id)
        if not current_record:
            return
        if was_at_least_x_minutes_ago_iso(current_record["time_last_sent"], 3):
            self.send_confirm_email_message(user_id, email)

    def update_email_address(
        self,
        user_id: str,
        user_sub: str,
        updated_email: str,
        last_email: str,
        previous_email_verified: bool,
    ):
        if updated_email == last_email:
            return
        if not self._user_pool.is_email_available(updated_email):
            raise ConflictError("Cannot update to specified email address")
        if previous_email_verified:
            return self._write_temporary_change_record(user_id, updated_email)
        return self._update_email_unverified(user_id, user_sub, updated_email)

    def _update_email_unverified(self, user_id: str, user_sub: str, updated_email: str):
        self.send_confirm_email_message(user_id, updated_email)
        self._update_registered_email_address(
            user_id, user_sub, updated_email, verified=False
        )
        self._user_manager.update_email_address(user_id, updated_email, verified=False)

    def _write_temporary_change_record(self, user_id: str, new_email: str):
        record: EmailChangeRecord = {
            "auth_id": user_id,
            "ttl": int(time()) + SECONDS_IN_A_DAY,
            "confirmation_id": make_short_uuid(),
            "new_email": new_email,
        }
        self._table_adapter.write(record)
        self._sender.send_email(
            "ConfirmEmailAddressChange",
            new_email,
            "Confirm Email Change",
            f"Click this link to confirm your recent email address change: https://app.{self._domain_name}/email/confirm?code={record['confirmation_id']}",
        )

    def confirm_change_record(
        self,
        user_id: str,
        user_sub: str,
        confirmation_id: str,
        previouly_verified: bool,
    ):
        if previouly_verified:
            record = self._get_temporary_change_record(user_id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            if not self._user_pool.is_email_available(record["new_email"]):
                raise ConflictError("Cannot update to specified email address")
            self._update_registered_email_address(
                record["auth_id"], user_sub, record["new_email"], verified=True
            )
            self._user_manager.update_email_address(
                user_id, record["new_email"], verified=True
            )
            self._stripe_manager.update_customer_email_address(
                user_id, record["new_email"], "personal"
            )
            self._delete_email_record(user_id)
        else:
            record = self._get_email_verification_record(user_id)
            if not record or record["confirmation_id"] != confirmation_id:
                return False
            self._verify_email_address(
                record["auth_id"], user_sub, record["email_address"]
            )
            self._user_manager.mark_email_as_verified(user_id)
            self._delete_email_record(user_id)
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

    def _update_registered_email_address(
        self, user_id: str, user_sub: str, updated_email: str, *, verified: bool
    ):
        logger.warning(
            'Updated email for user "%s" to "%s"; verified?: %s',
            user_id,
            updated_email,
            verified,
        )
        self._user_pool.update_user_attributes_via_username(
            user_sub, {"email": updated_email, "email_verified": str(verified).lower()}
        )
        self._user_manager.update_email_address(user_id, updated_email, verified=True)

    def _verify_email_address(self, user_id: str, user_sub: str, email_address: str):
        logger.warning('Updated email verified status for user "%s"', user_id)
        self._user_pool.update_user_attributes_via_username(
            user_sub,
            {"email_verified": "true"},
        )
        self._user_manager.update_email_address(user_id, email_address, verified=True)
        if self._event_manager:
            event: EmailVerifiedEvent = {
                "event_type": EventType.CONFIRM_EMAIL,
                "payload": {"email_address": email_address},
            }
            self._event_manager.run_event(user_id, event)
