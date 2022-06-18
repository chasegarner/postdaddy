from dataclasses import dataclass
import itertools
from typing import Optional, TypedDict, Union, cast
from uuid import uuid4

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.email import EmailVerifiedEvent
from shared.events.context import RunnerContext
from shared.events.model import EventBase, EventType
from shared.error import PermissionsError, PreconditionError, ResourceNotFoundError
from shared.sqs import SqsAdapter
from shared.user import UserPool


TEAM_CONTROL_ROW_KEY = "TEAM"


@dataclass
class TeamMetadata:
    name: str
    description: str
    # domain_name: str  # To restrict a team to a domain (this should be one level up)


@dataclass
class ContextMetadata:
    name: str
    description: str


class TeamPermissions(TypedDict):
    can_create_contexts: bool
    can_edit_contexts: bool
    can_delete_contexts: bool
    can_edit_autoresponder: bool


class ContextPermissions(TypedDict):
    is_admin: bool
    can_schedule_posts: bool
    can_edit_scheduled_posts: bool
    can_delete_scheduled_posts: bool
    can_create_content: bool
    can_edit_content: bool
    can_delete_content: bool
    can_add_reddit_accounts: bool
    can_delete_reddit_accounts: bool
    can_access_csv_import: bool
    monthly_post_quota: Optional[int]


class TeamRow(TypedDict):
    # Although this is named team_context_id, for a team row, it only
    # contains the team_id
    team_context_id: str
    name: str
    description: str
    sort_key: str
    owner: str


class TeamMembershipRow(TypedDict):
    # This type can represent a membership or an invite. In the case of an
    # invite, pending is True and sort_key can be an email address instead of the
    # typical UUID.
    team_context_id: str
    sort_key: str
    is_admin: bool
    pending: bool
    invited_by: str


@dataclass
class Invite:
    requesting_team_id: str
    requesting_team_name: str
    invitee_email_address: str
    requestor_name: Optional[str] = None
    requestor_email: Optional[str] = None


@dataclass
class Membership:
    team_name: str
    team_id: str


class ContextRow(TypedDict):
    team_context_id: str
    name: str
    description: str
    sort_key: str


class ContextMembershipRow(TypedDict):
    team_context_id: str
    sort_key: str
    permissions: ContextPermissions


class ContextRedditAccountAssociationRow(TypedDict):
    team_context_id: str
    sort_key: str


class TeamResponse(TypedDict):
    is_admin: bool
    contexts: dict[str, ContextPermissions]


class MembershipResponse(TypedDict):
    teams: dict[str, TeamResponse]


class InviteEvent(EventBase):
    app_user_id_or_email: str
    team_id: str
    inviter_email: str


class TeamManager:
    def __init__(
        self, team_table_name: str, user_pool: UserPool, event_queue: SqsAdapter
    ):
        self._adapter = DynamoAdapter(team_table_name)
        self._user_pool = user_pool

    def create_new_team(self, user_id: str, metadata: TeamMetadata):
        # TODO: Chance of a UUID collision, so change this to "write_strict"
        team_id = _generate_team_id()
        self._adapter.write(
            _build_team_row(owner=user_id, team_id=team_id, team_metadata=metadata)
        )
        self._adapter.write(
            _build_team_membership_row(
                user_id_or_email_address=user_id,
                team_id=team_id,
                is_admin=True,
                pending=False,
                invited_by=user_id,
            )
        )
        self.create_context(user_id, team_id, ContextMetadata("Default Context", ""))

    def delete_team(self) -> None:
        # TODO: This must trigger a content deletion cascade.
        raise NotImplementedError

    def get_team_metadata(self, team_id: str):
        data = self._adapter.read(
            {"name": "team_context_id", "value": team_id},
            {"name": "sort_key", "value": TEAM_CONTROL_ROW_KEY},
        )
        data = cast(Optional[TeamRow], data)
        if not data:
            return None
        return TeamMetadata(data["name"], data["description"])

    def update_team_metadata(self, user_id: str, team_id: str, metadata: TeamMetadata):
        if not self._is_user_team_admin(user_id, team_id):
            raise PermissionsError("User doesn't have permission to edit this team")
        self._adapter.update(
            {"name": "team_context_id", "value": team_id},
            {"name": "sort_key", "value": TEAM_CONTROL_ROW_KEY},
            {"name": metadata.name, "description": metadata.description},
        )

    def send_team_invite(self, email_address: str, team_id: str, sender_user_id: str):
        # If the email address is already registered, link it to Cognito so that it can follow a potential email address change
        user_id = self._get_user_uuid_if_applicable(email_address)
        self._adapter.write(
            _build_team_membership_row(
                user_id_or_email_address=user_id if user_id else email_address,
                team_id=team_id,
                is_admin=False,
                pending=True,
                invited_by=sender_user_id,
            )
        )
        # Send an email notifying the user that they've been invited to join a team
        # The email should be delayed a few minutes to ensure that the adder didn't make a mistake or a typo.
        # On email confirmation, an event should be posted that allows invites to be linked to an account via user uuid
        # self._event_manager.send_event()

    def link_invites_to_account(self, email_address: str):
        # TODO: Update this to use the transaction API cause it won't leave things in a potentially bad state.
        invites = self.get_pending_invites(email_address)
        user_id = self._user_pool.get_user_info_via_username(email_address)["sub"]
        for invite in invites:
            self._adapter.delete(
                {"name": "team_context_id", "value": invite.requesting_team_id},
                {"name": "sort_key", "value": invite.invitee_email_address},
            )
        self._adapter.batch_write(
            [
                {"team_context_id": invite.requesting_team_id, "sort_key": user_id}
                for invite in invites
            ]
        )

    def _get_user_uuid_if_applicable(self, email_address: str):
        # TODO: "u" and check raise if user does not exist
        try:
            return (
                "u" + self._user_pool.get_user_info_via_username(email_address)["sub"]
            )
        except Exception:
            return None

    def get_pending_invites(self, email_address: str):
        # TODO: Only allow this to be called if email address has been verified.
        invite_records = self._get_membership_records(email_address)
        return list(self._populate_invites(invite_records))
        # Return: team_id, team_name, owner's email
        # Here, return the owner's user ID so it can be queried in Cognito

    def get_team_memberships(self, user_id: str):
        membership_records = self._get_membership_records(user_id)
        return list(self._populate_memberships(membership_records))

    def get_invite(self, user_id_or_email_address: str, team_id: str) -> Invite:
        # TODO: This is far from finished
        intermediate = self._get_user_team_record(user_id_or_email_address, team_id)
        if not intermediate:
            raise ResourceNotFoundError("Invite does not exist")
        if not intermediate["pending"]:
            raise PreconditionError("Invite is already a membership")
        metadata = self.get_team_metadata(team_id)
        if not metadata:
            raise PreconditionError("Invite found, but no team exists")
        return Invite(
            intermediate["invited_by"], metadata.name, user_id_or_email_address
        )

    def _get_membership_records(self, uid_or_email_address: str):
        query = QueryArgsBuilder(
            {"name": "sort_key", "value": uid_or_email_address}, index_name="ByUser"
        ).exact()
        invite_records = list(
            itertools.chain.from_iterable(list(self._adapter.query_all(query)))
        )
        invite_records = cast(list[TeamMembershipRow], invite_records)
        return invite_records

    def _populate_invites(self, invite_records: list[TeamMembershipRow]):
        for invite in invite_records:
            metadata = self.get_team_metadata(invite["team_context_id"])
            name = metadata.name if metadata else "(error)"
            yield Invite(invite["team_context_id"], name, invite["sort_key"])

    def _populate_memberships(self, membership_records: list[TeamMembershipRow]):
        # I don't really like this approach since an extra read is required per membership to get the team name,
        # but I'm rolling with it for now
        for membership in membership_records:
            metadata = self.get_team_metadata(membership["team_context_id"])
            name = metadata.name if metadata else "(error)"
            yield Membership(name, membership["team_context_id"])

    def _is_user_team_admin(self, user_id: str, team_id: str):
        user_membership = self._get_user_team_record(user_id, team_id)
        return (
            user_membership
            and user_membership["pending"] is False
            and user_membership["is_admin"]
        )

    def _get_user_team_record(self, user_id: str, team_id: str):
        result = self._adapter.read(
            {"name": "team_context_id", "value": team_id},
            {"name": "sort_key", "value": user_id},
        )
        result = cast(Optional[TeamMembershipRow], result)
        return result

    def delete_pending_invite(self, user_id: str, team_id: str):
        self._adapter.delete(
            {"name": "team_context_id", "value": team_id},
            {"name": "sort_key", "value": user_id},
        )

    def delete_team_membership(self, user_id: str, team_id: str):
        # Just an alias due to the implementation
        return self.delete_pending_invite(user_id, team_id)

    def confirm_pending_invite(self, user_id: str, team_id: str):
        self._adapter.update(
            {"name": "team_context_id", "value": team_id},
            {"name": "sort_key", "value": user_id},
            {"pending": False},
        )

    def create_context(
        self, owner: str, team_id: str, context_metadata: ContextMetadata
    ):
        context_id = _generate_context_id()
        team_context_id = f"{team_id}_{context_id}"
        self._adapter.write(_build_context_row(team_context_id, context_metadata))
        self._adapter.write(
            _build_context_membership(
                user_id=owner, team_context_id=team_context_id, is_admin=True
            )
        )

    def delete_context(self, team_context_id: str):
        # Ensure that this isn't the last remaining context
        # TODO: What happens to all of the content associated with a context when it's deleted?
        # TODO: Will this fail since there are multiple types of rows using team_context_id?
        self._adapter.delete_with_partition_key_only(
            {"name": "team_context_id", "value": team_context_id}
        )

    def add_user_to_context(self, user_id: str, team_context_id: str):
        self._adapter.write(
            _build_context_membership(user_id=user_id, team_context_id=team_context_id)
        )

    def delete_user_from_context(self, user_id: str, team_context_id: str):
        self._adapter.delete(
            {"name": "sort_key", "value": user_id},
            {"name": "team_context_id", "value": team_context_id},
        )

    def update_user_permissions_for_context(self):
        pass

    def get_user_permissions_for_team(self, user_id: str, team_id: str):
        pass

    def get_user_permissions_for_context(self, user_id: str, team_context_id: str):
        result = self._adapter.read(
            {"name": "sort_key", "value": user_id},
            {"name": "team_context_id", "value": team_context_id},
        )
        result = cast(Optional[ContextMembershipRow], result)
        if not result:
            raise RuntimeError("Why did we get here???")
        return result["permissions"]

    def get_teams_and_contexts_for_user(
        self, user_id: str
    ) -> None:  # MembershipResponse:
        result = self._adapter.query(
            QueryArgsBuilder({"name": "sort_key", "value": user_id}).exact()
        )
        result = cast(list[Union[TeamRow, ContextMembershipRow]], result)

    def is_user_admin_of_team(self, user_id: str, team_id: str):
        result = self._adapter.read(
            {"name": "sort_key", "value": user_id},
            {"name": "team_context_id", "value": team_id},
        )
        result = cast(Optional[TeamRow], result)
        return result is not None

    def add_reddit_account_to_context(self, team_context_id: str, account_name: str):
        # Check if reddit account connection exists
        self._adapter.write(
            _build_reddit_context_row(
                team_context_id=team_context_id, reddit_account_name=account_name
            )
        )

    def delete_reddit_account_from_context(self, reddit_account_name: str):
        # TODO: What to do with scheduled posts for reddit account?
        pass

    def validate_reddit_account_is_in_context(
        self, team_context_id: str, account_name: str
    ):
        result = self._adapter.read(
            {"name": "sort_key", "value": _build_reddit_account_key(account_name)},
            {"name": "team_context_id", "value": team_context_id},
        )
        result = cast(Optional[ContextRedditAccountAssociationRow], result)
        return result is not None


def _generate_team_id():
    return f"t{str(uuid4())}"


def _generate_context_id():
    return f"c{str(uuid4())}"


def _build_team_row(
    *, owner: str, team_id: str, team_metadata: TeamMetadata
) -> TeamRow:
    return {
        "team_context_id": team_id,
        "name": team_metadata.name,
        "description": team_metadata.description,
        "sort_key": TEAM_CONTROL_ROW_KEY,
        "owner": owner,
    }


def _build_team_membership_row(
    *,
    user_id_or_email_address: str,
    team_id: str,
    invited_by: str,
    is_admin: bool = False,
    pending: bool = False,
) -> TeamMembershipRow:
    return {
        "team_context_id": team_id,
        "sort_key": user_id_or_email_address,
        "is_admin": is_admin,
        "pending": pending,
        "invited_by": invited_by,
    }


def _build_context_row(
    team_context_id: str, context_metadata: ContextMetadata
) -> ContextRow:
    return {
        "team_context_id": team_context_id,
        "name": context_metadata.name,
        "description": context_metadata.description,
        "sort_key": "CONTEXT",
    }


def _build_context_membership(
    *, user_id: str, team_context_id: str, is_admin: bool = False
) -> ContextMembershipRow:
    return {
        "team_context_id": team_context_id,
        "sort_key": user_id,
        "permissions": {
            "is_admin": is_admin,
            "can_schedule_posts": True,
            "can_edit_scheduled_posts": True,
            "can_delete_scheduled_posts": True,
            "can_create_content": True,
            "can_edit_content": True,
            "can_delete_content": True,
            "can_add_reddit_accounts": True,
            "can_delete_reddit_accounts": True,
            "can_access_csv_import": True,
            "monthly_post_quota": None,
        },
    }


def _build_reddit_context_row(
    *, team_context_id: str, reddit_account_name: str
) -> ContextRedditAccountAssociationRow:
    return {
        "team_context_id": team_context_id,
        "sort_key": _build_reddit_account_key(reddit_account_name),
    }


def _build_reddit_account_key(account_name: str):
    return f"account_{account_name}"


def register_event_types():
    return {
        EventType.CONFIRM_EMAIL: _convert_email_invites_to_uuid_invites,
        EventType.SEND_INVITE: _send_email_to_invitee,
    }


def _convert_email_invites_to_uuid_invites(
    context: RunnerContext, confirm_email_record: EmailVerifiedEvent
):
    manager = TeamManager(
        context.team_table_name, UserPool(context.user_pool_id), context.event_queue
    )
    manager.link_invites_to_account(confirm_email_record["email_address"])


def _send_email_to_invitee(context: RunnerContext, invite_event: InviteEvent):
    manager = TeamManager(
        context.team_table_name, UserPool(context.user_pool_id), context.event_queue
    )
    invite = manager.get_invite(
        invite_event["app_user_id_or_email"], invite_event["team_id"]
    )
    if not invite:
        return
    # Ensure that the invite still exists
    # Resolve the name of the team and/or user that sent the invitation
    # Send email. Different template based on whether they're an existing user or never used Agent
    context.email_sender.send_email(
        invite.invitee_email_address,
        f"Invite to join team {invite.requesting_team_name}",
        f'You\'ve been invited by {invite.requestor_name} to join team "{invite.requesting_team_name}" in Agent for Reddit! You can accept or deny this request on your team memberships page: ...',
    )
