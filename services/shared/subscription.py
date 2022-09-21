from datetime import datetime, timezone
from dateutil.relativedelta import relativedelta
from enum import Enum
from typing import Literal, Optional, TypedDict, Union, cast

from shared.dynamo import DynamoAdapter
from shared.error import PreconditionError
from shared.stripe import StripeManager
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


_METADATA_KEY = "METADATA"
_FREE_PERSONAL_POST_COUNT = 5


class SubscriptionDuration(str, Enum):
    MONTHLY = "monthly"
    YEARLY = "yearly"


class PersonalSubscriptionTypes(str, Enum):
    NONE = "none"
    BASIC = "basic"
    PREMIUM = "premium"
    UNLIMITED = "unlimited"


class TeamSubscriptionTypes(str, Enum):
    NONE = "team-none"
    SMALL_BUSINESS = "business"
    ENTERPRISE = "enterprise"


SubscriptionType = Union[PersonalSubscriptionTypes, TeamSubscriptionTypes]


class SubscriptionRow(TypedDict):
    id: str
    composite_key: Literal["METADATA"]
    expiry_date: str
    type: SubscriptionType


class StripeCustomerRow(TypedDict):
    id: str  # user_id
    composite_key: Literal["stripe"]
    customer_id: str


class Subscription:
    def __init__(
        self,
        principal_id: str,
        type_: SubscriptionType,
        expiry_date: str,
        personal: bool,
    ):
        self._owner = principal_id
        self._type = type_
        self._expiry_date = expiry_date
        self._personal = personal

    @property
    def type(self):
        return self._type

    @property
    def reddit_account_connection_limit(self):
        return _SUBSCRIPTION_PROPERTIES[self._type]["reddit_account_connection_limit"]

    # @property
    # def properties(self):
    #     return _SUBSCRIPTION_PROPERTIES[self._type]

    def is_personal(self):
        return self._personal

    def is_active(self):
        return True  # This is temporary for limit testing.
        if self._type not in [
            PersonalSubscriptionTypes.NONE,
            TeamSubscriptionTypes.NONE,
        ]:
            expiry_time = get_datetime_from_iso_string(self._expiry_date)
            return expiry_time < datetime.utcnow().replace(tzinfo=timezone.utc)
        return False

    def is_free_subscription(self):
        return self.type is PersonalSubscriptionTypes.NONE

    def get_post_limit(self):
        if not self.is_active():
            return _FREE_PERSONAL_POST_COUNT if self.is_personal() else 0
        return _SUBSCRIPTION_PROPERTIES[self._type]["monthly_post_limit"]

    def has_content_manager_access(self):
        if self.is_personal():
            return self.is_active() and self.type not in [
                PersonalSubscriptionTypes.NONE,
                PersonalSubscriptionTypes.BASIC,
            ]
        else:
            return True


class SubscriptionManager:
    def __init__(
        self,
        subscription_table_name: str,
        *,
        stripe_manager: Optional[StripeManager] = None
    ):
        self._data_handle = DynamoAdapter(subscription_table_name)
        self._stripe_manager = stripe_manager

    def get_stripe_id_for_user(self, user_id: str, email_address: str):
        if not self._stripe_manager:
            raise PreconditionError("Stripe manager not instantiated")
        customer_row = self._get_stripe_info_for_user(user_id)
        if customer_row:
            return customer_row["customer_id"]
        customer = self._stripe_manager.create_customer(
            metadata={"user_id": user_id}, email_address=email_address
        )
        self._data_handle.write(
            {"id": user_id, "composite_key": "stripe", "customer_id": customer}
        )
        return customer

    def _get_stripe_info_for_user(self, user_id: str):
        data = self._data_handle.read(
            {"name": "id", "value": user_id},
            {"name": "composite_key", "value": "stripe"},
        )
        return cast(Optional[StripeCustomerRow], data)

    def write_subscription(
        self,
        principal_id: str,
        type: SubscriptionType,
        duration: SubscriptionDuration,
    ):
        if type in {PersonalSubscriptionTypes.NONE, TeamSubscriptionTypes.NONE}:
            return self._delete_subscription(principal_id)
        return self._write_subscription(principal_id, type, duration)

    def _write_subscription(
        self,
        principal_id: str,
        type: SubscriptionType,
        duration: SubscriptionDuration,
    ):
        subscription_row: SubscriptionRow = {
            "id": principal_id,
            "composite_key": _METADATA_KEY,
            "expiry_date": _compute_expiry_date_string(duration),
            "type": type,
        }
        self._data_handle.write(subscription_row)

    def _delete_subscription(self, principal_id: str):
        self._data_handle.delete(
            {"name": "id", "value": principal_id},
            {"name": "composite_key", "value": _METADATA_KEY},
        )

    # def update_personal_subscription(
    #     self,
    #     principal_id: str,
    #     type: PersonalSubscriptionTypes,
    #     duration: SubscriptionDuration,
    # ):
    #     if self._get_subscription_row(principal_id) is None:
    #         raise RuntimeError(
    #             "Attempting to update a subscription instead of writing a new one"
    #         )
    #     self._data_handle.update(
    #         {"name": "id", "value": principal_id},
    #         {"name": "composite_key", "value": _PERSONAL_IDENTIFIER},
    #         {"expiry_date": _compute_expiry_date_string(duration), "type": type.name},
    #     )

    def get_subscription(self, principal_id: str):
        is_team = principal_id.startswith("t")
        subscription_row = self._get_subscription_row(principal_id)
        if not subscription_row:
            return Subscription(
                principal_id,
                TeamSubscriptionTypes.NONE
                if is_team
                else PersonalSubscriptionTypes.NONE,
                "",
                not is_team,
            )

        return Subscription(
            principal_id,
            subscription_row["type"],
            subscription_row["expiry_date"],
            not is_team,
        )

    def _get_subscription_row(self, principal_id: str):
        subscription_row = self._data_handle.read(
            {"name": "id", "value": principal_id},
            {"name": "composite_key", "value": _METADATA_KEY},
        )
        return cast(Optional[SubscriptionRow], subscription_row)


def _compute_expiry_date_string(duration: SubscriptionDuration):
    if duration == SubscriptionDuration.MONTHLY:
        expiry_datetime = now() + relativedelta(months=1)
    elif duration == SubscriptionDuration.YEARLY:
        expiry_datetime = now() + relativedelta(years=1)
    else:
        raise RuntimeError("Unrecognized subscription time period")
    return get_iso_time_string(expiry_datetime)


class SubscriptionProperties(TypedDict):
    monthly_post_limit: Optional[int]
    reddit_account_connection_limit: Optional[int]
    content_manager_access: bool
    team_member_count: Optional[int]


_SUBSCRIPTION_PROPERTIES: dict[SubscriptionType, SubscriptionProperties] = {
    PersonalSubscriptionTypes.NONE: {
        "monthly_post_limit": _FREE_PERSONAL_POST_COUNT,
        "reddit_account_connection_limit": 1,
        "content_manager_access": False,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.BASIC: {
        "monthly_post_limit": 120,
        "reddit_account_connection_limit": 3,
        "content_manager_access": False,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.PREMIUM: {
        "monthly_post_limit": 150,
        "reddit_account_connection_limit": 3,
        "content_manager_access": True,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.UNLIMITED: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": None,
        "content_manager_access": True,
        "team_member_count": None,
    },
    TeamSubscriptionTypes.NONE: {
        "monthly_post_limit": 0,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
    },
    TeamSubscriptionTypes.SMALL_BUSINESS: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
    },
    TeamSubscriptionTypes.ENTERPRISE: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": None,
        "content_manager_access": True,
        "team_member_count": 100,
    },
}
