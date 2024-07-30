from dataclasses import KW_ONLY, dataclass
from decimal import Decimal
import logging
from typing import Any, Literal, NotRequired, TypedDict, cast

from shared.cognito import HighLevelCognitoClient
from shared.dynamo import ConditionError, DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.event_manager import EventManager
from shared.events.account import (
    EmailVerifiedEvent,
    SubscribeUserToListEvent,
    UnsubscribeUserFromListEvent,
    UserEmailAddressUpdatedEvent,
    UserNameUpdatedEvent,
)
from shared.events.model import EventType
from shared.marketing.model import MarketingEmailType, MarketingTier

logger = logging.getLogger(__name__)


_MARKETING_EMAIL_TYPE_TO_KEY_NAME: dict[MarketingEmailType, str] = {
    MarketingEmailType.PRODUCT_OFFERS: "product_offers",
    MarketingEmailType.PRODUCT_UPDATES: "product_updates",
    MarketingEmailType.PRODUCT_FEEDBACK: "product_feedback",
}


class _MarketingEmailPreferences(TypedDict):
    product_updates: bool
    product_offers: bool
    product_feedback: NotRequired[bool]


class _UserMarketingInfo(TypedDict):
    contact_id: int | Decimal | None
    tier: MarketingTier
    preferences: _MarketingEmailPreferences


class _UserRecord(TypedDict):
    id: str
    sk: Literal["user"]
    email: str
    verified: bool
    name: str
    marketing: _UserMarketingInfo
    banned: NotRequired[bool]
    eligible_for_referral: NotRequired[bool]


@dataclass(frozen=True)
class User:
    _: KW_ONLY
    id: str
    email: str
    email_verified: bool
    marketing: _UserMarketingInfo
    _name: str | None = None
    admin: bool = False
    spoofer: bool = False
    banned: bool
    eligible_for_referral: bool

    @property
    def name(self):
        return None if self._name is None or self._name.strip() == "" else self._name

    def can_spoof(self):
        return self.spoofer


class NativeUserManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._adapter = table_adapter

    def unsafe_add_user(
        self,
        user_id: str,
        *,
        name: str,
        email_address: str,
        email_verified: bool,
        marketing_contact_id: int | None,
        marketing_tier: MarketingTier,
        marketing_opt_in: bool,
    ):
        new_user: _UserRecord = {
            "id": user_id,
            "sk": "user",
            "email": email_address.lower(),
            "verified": email_verified,
            "name": name,
            "marketing": {
                "contact_id": marketing_contact_id,
                "preferences": {
                    "product_offers": marketing_opt_in,
                    "product_updates": marketing_opt_in,
                    "product_feedback": marketing_opt_in,
                },
                "tier": marketing_tier,
            },
            "eligible_for_referral": True,
        }

        self._adapter.write(new_user)

    def get_user(self, user_id: str):
        user_record = self._get_user(user_id)
        if not user_record:
            raise UserDoesNotExistError(user_id)
        return User(
            id=user_record["id"],
            email=user_record["email"],
            email_verified=user_record["verified"],
            _name=user_record["name"],
            marketing=user_record["marketing"],
            banned=user_record.get("banned", False),
            eligible_for_referral=user_record.get("eligible_for_referral", False),
        )

    def get_user_by_email_address(self, email_address: str):
        user_record = self._get_user_by_email_address(email_address)
        if not user_record:
            raise UserDoesNotExistError(email_address)
        return User(
            id=user_record["id"],
            email=user_record["email"],
            email_verified=user_record["verified"],
            _name=user_record["name"],
            marketing=user_record["marketing"],
            banned=user_record.get("banned", False),
            eligible_for_referral=user_record.get("eligible_for_referral", False),
        )

    def unsafe_delete_user(self, user_id: str):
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

    def unsafe_update_name(self, user: User, name: str):
        cleaned_name = name.strip()
        try:
            self._adapter.update(
                _make_user_record_partition_key(user.id),
                _make_user_record_sort_key(),
                {"name": cleaned_name},
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to update a user's name (id: %s, email: %s, new name: %s), user record was not found",
                user.id,
                user.email,
                name,
            )

    def unsafe_update_email_address(
        self, user: User, email_address: str, *, verified: bool
    ):
        cleaned_email = email_address.lower().strip()
        try:
            self._adapter.update(
                _make_user_record_partition_key(user.id),
                _make_user_record_sort_key(),
                {"email": cleaned_email, "verified": verified},
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to update a user's email address (id: %s, old email: %s, new email: %s), user record was not found",
                user.id,
                user.email,
                cleaned_email,
            )

    def unsafe_mark_email_address_as_verified(self, user: User):
        try:
            self._adapter.update(
                _make_user_record_partition_key(user.id),
                _make_user_record_sort_key(),
                {"verified": True},
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to mark a user's email address as verified (id: %s, email: %s), user record was not found",
                user.id,
                user.email,
            )

    def unsafe_update_marketing_contact_id(self, user: User, contact_id: int):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"marketing": {"contact_id": contact_id}},
            merge_maps=True,
        )

    def unsafe_update_marketing_email_preference(
        self, user: User, marketing_email_type: MarketingEmailType, *, enabled: bool
    ):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {
                "marketing": {
                    "preferences": {
                        _MARKETING_EMAIL_TYPE_TO_KEY_NAME[marketing_email_type]: enabled
                    }
                }
            },
            merge_maps=True,
        )

    def unsafe_update_marketing_tier(
        self, user: User, new_marketing_tier: MarketingTier
    ):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"marketing": {"tier": new_marketing_tier}},
            merge_maps=True,
        )

    def unsafe_ban_user(self, user: User):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"banned": True},
        )

    def unsafe_unban_user(self, user: User):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"banned": False},
        )

    def unsafe_mark_user_as_referral_ineligible(self, user: User):
        self._adapter.update(
            _make_user_record_partition_key(user.id),
            _make_user_record_sort_key(),
            {"eligible_for_referral": False},
        )


def _make_user_record_partition_key(user_id: str) -> DynamoKey:
    return {"name": "id", "value": user_id}


def _make_user_record_sort_key() -> DynamoKey:
    return {"name": "sk", "value": "user"}


class UserDoesNotExistError(Exception):
    def __init__(self, user_id: str, *args: Any, **kwargs: Any):
        super().__init__(f"User with id {user_id} does not exist", *args, **kwargs)
        self.user_id = user_id


class ReadOnlyUserManager:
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
            error_message = "internal"
            raise UserDoesNotExistError(error_message)
        native_user = self._native_user_manager.get_user(cognito_user.id)
        return User(
            id=native_user.id,
            email=native_user.email,
            email_verified=native_user.email_verified,
            _name=native_user.name,
            admin=cognito_user.admin,
            spoofer=cognito_user.spoofer,
            marketing=native_user.marketing,
            banned=native_user.banned,
            eligible_for_referral=native_user.eligible_for_referral,
        )

    def get_user(self, user_id: str):
        return self._native_user_manager.get_user(user_id)

    def get_user_by_email_address(self, email_address: str):
        return self._native_user_manager.get_user_by_email_address(email_address)

    def is_email_address_available(self, email: str):
        return self._cognito_client.is_email_available(email)


class UserManager(ReadOnlyUserManager):
    def __init__(
        self,
        native_user_manager: NativeUserManager,
        cognito_client: HighLevelCognitoClient,
        event_manager: EventManager,
    ):
        super().__init__(native_user_manager, cognito_client)
        self._event_manager = event_manager

    def delete_user(self, user: User):
        self._cognito_client.delete_user(user.email, user.id)
        self._native_user_manager.unsafe_delete_user(user.id)

    def delete_user_by_id_and_email_address(self, id_: str, email: str):
        self._cognito_client.delete_user(email, id_)
        self._native_user_manager.unsafe_delete_user(id_)

    def ban_user(self, user: User):
        self._cognito_client.disable_user(user.email)
        self._native_user_manager.unsafe_ban_user(user)

    def unban_user(self, user: User):
        self._cognito_client.enable_user(user.email)
        self._native_user_manager.unsafe_unban_user(user)

    def update_name(self, user: User, name: str, auth_token: str):
        self._cognito_client.update_user_attributes(auth_token, {"name": name.strip()})
        self._native_user_manager.unsafe_update_name(user, name)
        event: UserNameUpdatedEvent = {
            "event_type": EventType.UPDATE_USER_NAME,
            "payload": {"name": name},
        }
        self._event_manager.run_event(user.id, event, retry_config={"max_retries": 3})

    def update_email_address(self, user: User, email_address: str, *, verified: bool):
        self._cognito_client.update_user_attributes_via_username(
            user.email,
            {
                "email": email_address.strip().lower(),
                "email_verified": str(verified).lower(),
            },
        )
        self._native_user_manager.unsafe_update_email_address(
            user, email_address, verified=verified
        )
        event: UserEmailAddressUpdatedEvent = {
            "event_type": EventType.UPDATE_USER_EMAIL_ADDRESS,
            "payload": {"email_address": email_address},
        }
        self._event_manager.run_event(user.id, event, retry_config={"max_retries": 3})

    def mark_email_address_as_verified(self, user: User):
        self._cognito_client.update_user_attributes_via_username(
            user.email,
            {"email_verified": "true"},
        )
        self._native_user_manager.unsafe_mark_email_address_as_verified(user)
        event: EmailVerifiedEvent = {
            "event_type": EventType.CONFIRM_EMAIL,
            "payload": {"email_address": user.email},
        }
        self._event_manager.run_event(user.id, event, retry_config={"max_retries": 3})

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

    def subscribe_user_to_list(self, user: User, email_type: MarketingEmailType):
        self._native_user_manager.unsafe_update_marketing_email_preference(
            user, email_type, enabled=True
        )
        if user.marketing["contact_id"] is not None:
            event: SubscribeUserToListEvent = {
                "event_type": EventType.SUBSCRIBE_USER_TO_LIST,
                "payload": {
                    "contact_id": int(user.marketing["contact_id"]),
                    "email_type": email_type,
                    "marketing_tier": user.marketing["tier"],
                },
            }
            self._event_manager.run_event(
                user.id, event, retry_config={"max_retries": 3}
            )

    def unsubscribe_user_from_list(self, user: User, email_type: MarketingEmailType):
        self._native_user_manager.unsafe_update_marketing_email_preference(
            user,
            email_type,
            enabled=False,
        )
        if user.marketing["contact_id"] is not None:
            event: UnsubscribeUserFromListEvent = {
                "event_type": EventType.UNSUBSCRIBE_USER_FROM_LIST,
                "payload": {
                    "contact_id": int(user.marketing["contact_id"]),
                    "email_type": email_type,
                    "marketing_tier": user.marketing["tier"],
                },
            }
            self._event_manager.run_event(
                user.id, event, retry_config={"max_retries": 3}
            )

    def mark_user_as_referral_ineligible(self, user: User):
        self._native_user_manager.unsafe_mark_user_as_referral_ineligible(user)
