from dataclasses import dataclass
import logging
from typing import Any, Literal, TypedDict, cast

from authenticator.model import Credentials
from shared.alerts import send_notification
from shared.cognito import AuthSpecificHighLevelCognitoClient, HighLevelCognitoClient
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.id_builder import IdBuilder

logger = logging.getLogger(__name__)


class _UserRecord(TypedDict):
    id: str
    sk: Literal["user"]
    email: str
    verified: bool
    name: str


@dataclass(frozen=True)
class User:
    id: str
    email: str
    email_verified: bool
    provider: str
    name: str | None = None
    admin: bool = False
    spoofer: bool = False

    def can_spoof(self):
        return self.spoofer


class NativeUserManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._adapter = table_adapter

    def UNSAFE_add_user(
        self, user_id: str, *, name: str, email_address: str, email_verified: bool
    ):
        new_user: _UserRecord = {
            "id": user_id,
            "sk": "user",
            "email": email_address.lower(),
            "verified": email_verified,
            "name": name,
        }
        self._adapter.write(new_user)

    def get_user(self, user_id: str):
        user_record = self._get_user(user_id)
        if not user_record:
            raise UserDoesNotExistError(user_id)
        return User(
            user_record["id"],
            user_record["email"],
            user_record["verified"],
            user_record["name"],
        )

    def get_user_by_email_address(self, email_address: str):
        user_record = self._get_user_by_email_address(email_address)
        if not user_record:
            raise UserDoesNotExistError(email_address)
        return User(
            user_record["id"],
            user_record["email"],
            user_record["verified"],
            "",
            user_record["name"],
        )

    def UNSAFE_delete_user(self, user_id: str):
        self._adapter.delete(
            _make_user_record_partition_key(user_id), _make_user_record_sort_key()
        )

    def _get_user(self, user_id: str):
        user = self._adapter.read(
            _make_user_record_partition_key(user_id), _make_user_record_sort_key()
        )
        return cast(_UserRecord | None, user)

    def _get_user_by_email_address(self, email_address: str):
        args = QueryArgsBuilder(
            {"name": "email", "value": email_address.lower()},
            index_name="ByEmailAddress",
        )
        response = self._adapter.query(args.all())
        user_items = cast(list[_UserRecord], response["Items"])
        try:
            return user_items[0]
        except IndexError:
            return None

    def UNSAFE_update_name(self, user: User, name: str):
        cleaned_name = name.strip()
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"name": cleaned_name},
            strict_update=True,
        )

    def UNSAFE_update_email_address(
        self, user: User, email_address: str, *, verified: bool
    ):
        cleaned_email = email_address.lower().strip()
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"email": cleaned_email, "verified": verified},
            strict_update=True,
        )

    def UNSAFE_mark_email_address_as_verified(self, user: User):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"verified": True},
            strict_update=True,
        )


def _make_user_record_partition_key(user_id: str) -> DynamoKey:
    return {"name": "id", "value": user_id}


def _make_user_record_sort_key() -> DynamoKey:
    return {"name": "sk", "value": "user"}


class UserDoesNotExistError(Exception):
    def __init__(self, user_id: str, *args: Any, **kwargs: Any):
        super().__init__(f"User with id {user_id} does not exist", *args, **kwargs)
        self.user_id = user_id


class UserManager:
    def __init__(
        self,
        native_user_manager: NativeUserManager,
        cognito_client: HighLevelCognitoClient,
    ):
        self._native_user_manager = native_user_manager
        self._cognito_client = cognito_client

    def get_interactive_user(self, auth_token: str):
        cognito_user = self._cognito_client.get_user(auth_token)
        if not cognito_user:
            # TODO
            raise UserDoesNotExistError("internal")
        native_user = self._native_user_manager.get_user(cognito_user.id)
        return User(
            native_user.id,
            native_user.email,
            native_user.email_verified,
            cognito_user.provider,
            native_user.name,
            cognito_user.admin,
            cognito_user.spoofer,
        )

    def get_user(self, user_id: str):
        return self._native_user_manager.get_user(user_id)

    def get_user_by_email_address(self, email_address: str):
        return self._native_user_manager.get_user_by_email_address(email_address)

    def is_email_address_available(self, email: str):
        return self._cognito_client.is_email_available(email)

    def delete_user(self, user: User):
        self._cognito_client.delete_user(user.email, user.id)
        self._native_user_manager.UNSAFE_delete_user(user.id)

    def delete_user_by_id_and_email_address(self, id_: str, email: str):
        self._cognito_client.delete_user(email, id_)
        self._native_user_manager.UNSAFE_delete_user(id_)

    def update_name(self, user: User, name: str, auth_token: str):
        self._cognito_client.update_user_attributes(auth_token, {"name": name.strip()})
        self._native_user_manager.UNSAFE_update_name(user, name)

    def update_email_address(self, user: User, email_address: str, *, verified: bool):
        self._cognito_client.update_user_attributes_via_username(
            user.email,
            {
                "email": email_address.strip().lower(),
                "email_verified": str(verified).lower(),
            },
        )
        self._native_user_manager.UNSAFE_update_email_address(
            user, email_address, verified=verified
        )

    def mark_email_address_as_verified(self, user: User):
        self._cognito_client.update_user_attributes_via_username(
            user.email,
            {"email_verified": "true"},
        )
        self._native_user_manager.UNSAFE_mark_email_address_as_verified(user)

    def update_password(
        self, auth_token: str, previous_password: str, new_password: str
    ):
        self._cognito_client.update_user_password(
            auth_token, previous_password, new_password
        )

    def update_password_by_email_address(self, email_address: str, new_password: str):
        self._cognito_client.update_user_password_via_username(
            email_address, new_password
        )


class UserSignUpManager(UserManager):
    def __init__(
        self,
        native_user_manager: NativeUserManager,
        cognito_client: AuthSpecificHighLevelCognitoClient,
    ):
        self._native_user_manager = native_user_manager
        self._cognito_client = cognito_client

    def sign_up(self, credentials: Credentials, id_builder: IdBuilder):
        user_id = self._cognito_client.sign_up(credentials, id_builder)
        self._native_user_manager.UNSAFE_add_user(
            user_id,
            name="",
            email_address=credentials.username.lower(),
            email_verified=False,
        )
        _send_signup_alert(credentials.username)
        return user_id

    def sign_up_with_socials(
        self, email_address: str, provider_username: str, id_builder: IdBuilder
    ):
        email_address = email_address.lower().strip()
        (
            tokens,
            unique_user_id,
        ) = self._cognito_client.create_native_user_and_link_social_account(
            email_address, provider_username, id_builder
        )
        self._native_user_manager.UNSAFE_add_user(
            unique_user_id,
            name="",
            email_address=email_address.lower(),
            email_verified=True,
        )
        _send_signup_alert(email_address)
        return tokens


def _send_signup_alert(email: str):
    send_notification(f"New PostDaddy signup: {email}")
