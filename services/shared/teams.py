# ruff: noqa

from collections.abc import Callable, Generator
import contextlib
from dataclasses import dataclass
from enum import StrEnum
import functools
import logging
from typing import (
    Any,
    Concatenate,
    Final,
    Literal,
    ParamSpec,
    ReadOnly,
    TypedDict,
    TypeVar,
    cast,
)

from shared.aws.dynamo import ConditionError, DynamoAdapter, QueryArgsBuilder
from shared.date import get_iso_time_string
from shared.error import (
    InvalidInputError,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
)
from shared.event_manager import EventManager
from shared.events.model import EventCore, EventType
from shared.principal import Principal
from shared.user import NativeUserManager, UserDoesNotExistError
from shared.util import make_short_uuid

# TODO (PD-10): Limit how many teams a user can join to 10.


_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
METADATA_ROW_KEY: Final = "METADATA"
MEMBERSHIP_CONTROL_ROW_KEY: Final = "MEMBERSHIP"


class UserTeamRole(StrEnum):
    OWNER = "owner"
    ADMINISTRATOR = "administrator"
    MEMBER = "member"


@dataclass(frozen=True)
class TeamMetadata:
    name: str
    description: str
    # domain_name: str  # To restrict a team to a domain (this should be one level up)


@dataclass(frozen=True)
class ContextMetadata:
    name: str
    description: str


class Permission(StrEnum):
    ADMIN = "admin"
    SCHEDULE_POSTS = "schedule_posts"
    EDIT_POSTS = "edit_posts"
    DELETE_POSTS = "delete_posts"
    UPLOAD_CONTENT = "upload_content"
    EDIT_CONTENT = "edit_content"
    DELETE_CONTENT = "delete_content"
    ADD_REDDIT_ACCOUNTS = "add_reddit_accounts"
    DELETE_REDDIT_ACCOUNTS = "delete_reddit_accounts"
    ACCESS_CSV_IMPORT = "access_csv_import"


_P = ParamSpec("_P")
_T = TypeVar("_T")

_SelfType = TypeVar("_SelfType")


def require(_permission: Permission):
    def inner(
        func: Callable[Concatenate[_SelfType, Principal, _P], _T]
    ) -> Callable[Concatenate[_SelfType, Principal, _P], _T]:
        @functools.wraps(func)
        def wrapper(
            self_type: _SelfType,
            principal: Principal,
            *args: _P.args,
            **kwargs: _P.kwargs,
        ):
            if principal.is_team():
                has_permission = True
                if not has_permission:
                    raise PermissionsError("Not allowed")
            return func(self_type, principal, *args, **kwargs)

        return wrapper

    return inner


# This would replace UserTeamRole
class TeamPermissions(TypedDict):
    can_create_contexts: ReadOnly[bool]
    can_edit_contexts: ReadOnly[bool]
    can_delete_contexts: ReadOnly[bool]
    can_add_reddit_accounts: ReadOnly[bool]
    can_delete_reddit_accounts: ReadOnly[bool]


class ContextPermissions(TypedDict):
    is_admin: ReadOnly[bool]
    can_schedule_posts: ReadOnly[bool]
    can_edit_scheduled_posts: ReadOnly[bool]
    can_delete_scheduled_posts: ReadOnly[bool]
    can_create_content: ReadOnly[bool]
    can_edit_content: ReadOnly[bool]
    can_delete_content: ReadOnly[bool]
    can_add_reddit_accounts: ReadOnly[bool]
    can_delete_reddit_accounts: ReadOnly[bool]
    can_access_csv_import: ReadOnly[bool]
    monthly_post_quota: ReadOnly[int | None]


class TeamRow(TypedDict):
    # Although this is named team_context_id, for a team row, it only
    # contains the team_id
    id: ReadOnly[str]
    name: ReadOnly[str]
    description: ReadOnly[str]
    sk: ReadOnly[str]
    creator: ReadOnly[str]


class TeamMembershipRow(TypedDict):
    # This type can represent a membership or an invite. In the case of an
    # invite, pending is True and sort_key can be an email address instead of the
    # typical UUID.
    id: ReadOnly[str]
    sk: ReadOnly[str]
    role: ReadOnly[UserTeamRole]
    pending: ReadOnly[bool]
    invited_by: ReadOnly[str]
    date_invited: ReadOnly[str]
    date_joined: ReadOnly[str | None]


@dataclass(frozen=True)
class Invite:
    requesting_team_id: str
    requesting_team_name: str
    invitee_email_address: str
    date_invited: str
    requestor_name: str | None = None
    requestor_email: str | None = None


@dataclass(frozen=True)
class ContextMembership:
    context_name: str
    context_id: str
    permissions: ContextPermissions


@dataclass(frozen=True)
class TeamMembership:
    team_name: str
    team_description: str
    team_id: str
    user_role: str
    contexts: list[ContextMembership]


@dataclass(frozen=True)
class TeamUser:
    name: str
    email: str
    id: str
    pending: bool
    role: UserTeamRole
    added_by: str


class ContextRow(TypedDict):
    id: ReadOnly[str]
    name: ReadOnly[str]
    description: ReadOnly[str]
    sk: ReadOnly[str]


class ContextMembershipRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    permissions: ReadOnly[ContextPermissions]


class ContextRedditAccountAssociationRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]


class TeamResponse(TypedDict):
    is_admin: ReadOnly[bool]
    contexts: ReadOnly[dict[str, ContextPermissions]]


class MembershipResponse(TypedDict):
    teams: ReadOnly[dict[str, TeamResponse]]


class InviteEventPayload(TypedDict):
    app_user_id_or_email: ReadOnly[str]
    team_id: ReadOnly[str]
    inviter_email: ReadOnly[str]


class InviteEvent(EventCore[InviteEventPayload, Literal[EventType.SEND_INVITE]]):
    pass


class DeleteTeamEventPayload(TypedDict):
    initiator: ReadOnly[str]
    contexts: ReadOnly[list[str]]


class DeleteTeamEvent(
    EventCore[DeleteTeamEventPayload, Literal[EventType.DELETE_TEAM]]
):
    pass


# TODO (PD-10): This isn't hooked up yet. When DeleteTeam is run, this event should be ignored.
class DeleteContextEventPayload(TypedDict):
    context_id: ReadOnly[str]
    initiator: ReadOnly[str]


class DeleteContextEvent(
    EventCore[DeleteContextEventPayload, Literal[EventType.DELETE_TEAM]]
):
    pass


class _MembershipsAndInvites(TypedDict):
    invites: ReadOnly[list[Invite]]
    teams: ReadOnly[list[TeamMembership]]


logger: Final = logging.getLogger(__name__)


class TeamManager:
    def __init__(
        self,
        team_table_adapter: DynamoAdapter,
        user_manager: NativeUserManager,
        event_manager: EventManager,
    ):
        self._adapter = team_table_adapter
        self._user_manager = user_manager
        self._event_manager = event_manager

    def create_new_team(self, user_id: str, metadata: TeamMetadata):
        # TODO (PD-10): Chance of a UUID collision, so update this to use the used UUID table to verify no collision before continuing
        team_id = _generate_team_id()
        self._adapter.write(
            _build_team_row(creator=user_id, team_id=team_id, team_metadata=metadata)
        )
        self._adapter.write(
            _build_team_membership_row(
                user_id_or_email_address=user_id,
                team_id=team_id,
                role=UserTeamRole.OWNER,
                pending=False,
                invited_by=user_id,
            )
        )
        self.create_context(user_id, team_id, ContextMetadata("Default Context", ""))
        return team_id

    def delete_team(self, initiator: str, team_id: str):
        # This operation could be more efficient, however, it should get called so
        # infrequently that it doesn't matter as much.
        # This should also be a transaction...
        if not self._is_user_team_owner(user_id=initiator, team_id=team_id):
            raise PermissionsError("User doesn't have permission to edit this team")
        contexts = self.get_contexts_for_team(team_id)
        for context in contexts:
            self.delete_context(team_id, context)
        self._delete_team_metadata_row(team_id)
        self._delete_all_team_membership_rows(team_id)
        # TODO (PD-10): The "DELETE_TEAM" event must trigger a content deletion cascade in other tables.
        # delete_event: DeleteTeamEvent = {
        #     "principal_id": team_id,
        #     "context": None,
        #     "retryable": False,
        #     "initiator": initiator,
        #     "event_type": EventType.DELETE_TEAM,
        # }
        # self._event_queue.enqueue(delete_event)
        delete_event: DeleteTeamEvent = {
            "event_type": EventType.DELETE_TEAM,
            "payload": {"initiator": initiator, "contexts": contexts},
        }
        self._event_manager.run_event(
            team_id, delete_event, retry_config={"max_retries": 3}
        )
        return team_id

    def _delete_team_metadata_row(self, team_id: str):
        self._adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": team_id},
            {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
        )

    def _delete_all_team_membership_rows(self, team_id: str):
        self._adapter.query_batch_delete(
            QueryArgsBuilder(
                {
                    "name": _PARTITION_KEY_NAME,
                    "value": _make_membership_row_partition_key(team_id),
                }
            ).all(),
            _SORT_KEY_NAME,
        )

    def get_team_metadata(self, team_id: str):
        data = self._adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": team_id},
            {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
        )
        data = cast(TeamRow | None, data)
        if not data:
            return None
        return TeamMetadata(data["name"], data["description"])

    def update_team_metadata(
        self,
        user_id: str,
        team_id: str,
        name: str | None,
        description: str | None,
    ):
        if not self.is_user_team_admin(user_id, team_id):
            raise PermissionsError("User doesn't have permission to edit this team")
        updates: dict[str, str] = {}
        if name:
            updates["name"] = name
        if description:
            updates["description"] = description
        self._adapter.update(
            {"name": _PARTITION_KEY_NAME, "value": team_id},
            {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
            updates,
        )

    def get_team_users(self, team_id: str, accessor: str):
        if not self.is_user_team_admin(accessor, team_id):
            raise PermissionsError("User does not have permission to view team users")
        query = QueryArgsBuilder(
            {
                "name": _PARTITION_KEY_NAME,
                "value": _make_membership_row_partition_key(team_id),
            }
        ).all()

        memberships = list(self._adapter.query_all(query))
        memberships = cast(list[TeamMembershipRow], memberships)

        return [self._get_user_info_for_team(row) for row in memberships]

    def _get_user_info_for_team(self, row: TeamMembershipRow):
        if "@" not in row[_SORT_KEY_NAME]:
            user = self._user_manager.get_user(row[_SORT_KEY_NAME][1:])
            if not user:
                raise ResourceNotFoundError("User not found")
            name = user.name or ""
            email = user.email
        else:
            user = {"name": "", "email": row[_SORT_KEY_NAME]}
            name = ""
            email = row[_SORT_KEY_NAME]
        return TeamUser(
            name,
            email,
            row[_SORT_KEY_NAME],
            row["pending"],
            row["role"],
            row["invited_by"],
        )

    def invite_users_to_team(
        self,
        principal_id: str,
        email_addresses: list[str],
        team_id: str,
        contexts: list[str],
        invited_by_user_id: str,
    ):
        if not self.is_user_team_admin(invited_by_user_id, team_id):
            raise PermissionsError(
                "User doesn't have permission to invite users to this team"
            )

        all_team_contexts = frozenset(self.get_contexts_for_team(team_id))
        for context in contexts:
            if context not in all_team_contexts:
                raise ResourceNotFoundError("Specified context(s) don't exist")

        succeeded_invite_emails: list[str] = []

        invites = list(
            self._make_team_invites(
                email_addresses,
                team_id,
                contexts,
                invited_by_user_id,
                succeeded_invite_emails,
            )
        )
        self._adapter.batch_write(cast(Any, invites))
        # Send an email notifying the user that they've been invited to join a team
        # The email should be delayed a few minutes to ensure that the adder didn't make a mistake or a typo.
        # On email confirmation, an event should be posted that allows invites to be linked to an account via user uuid
        # self._event_manager.send_event()

        for invite in invites:
            if "invited_by" not in invite:
                continue
            payload: InviteEventPayload = {
                "app_user_id_or_email": invite[_SORT_KEY_NAME],
                "team_id": invite[_PARTITION_KEY_NAME].split("_")[-1],
                "inviter_email": invite["invited_by"],
            }
            unsafe_payload = cast(Any, payload)
            self._event_manager.run_event(
                principal_id,
                {"event_type": EventType.SEND_INVITE, "payload": unsafe_payload},
                retry_config={"max_retries": 3},
            )

        return sorted(succeeded_invite_emails)

    def _make_team_invites(
        self,
        email_addresses: list[str],
        team_id: str,
        contexts: list[str],
        invited_by_user_id: str,
        succeeded_invite_emails: list[str],
    ) -> Generator[TeamMembershipRow | ContextMembershipRow, Any, None]:
        for email_address in email_addresses:
            yield from self._make_team_invite(
                email_address,
                team_id,
                contexts,
                invited_by_user_id,
                succeeded_invite_emails,
            )

    def _make_team_invite(
        self,
        email_address: str,
        team_id: str,
        contexts: list[str],
        invited_by_user_id: str,
        succeeded_invite_emails: list[str],
    ):
        # If the email address is already registered, link it to Cognito so that it can follow a potential email address change
        user_id = self._get_user_uuid_if_applicable(email_address)
        if self._get_user_team_record(
            user_id=user_id if user_id else email_address, team_id=team_id
        ):
            return
        succeeded_invite_emails.append(email_address)
        yield _build_team_membership_row(
            user_id_or_email_address=user_id if user_id else email_address,
            team_id=team_id,
            role=UserTeamRole.MEMBER,
            pending=True,
            invited_by=invited_by_user_id,
        )
        for context in contexts:
            yield _build_context_membership(
                user_id=user_id if user_id else email_address,
                team_context_id=f"{team_id}_{context}",
            )

    def link_invites_to_account(self, email_address: str):
        # TODO (PD-10): Update this to use the transaction API cause it won't leave things in a potentially bad state.
        user_id = self._get_user_uuid_if_applicable(email_address)
        if not user_id:
            raise ResourceNotFoundError("User not found")
        invites = self._get_membership_records(email_address)
        new_rows = [{**invite, _SORT_KEY_NAME: user_id} for invite in invites]

        self._adapter.batch_delete(
            [
                {
                    _PARTITION_KEY_NAME: invite[_PARTITION_KEY_NAME],
                    _SORT_KEY_NAME: invite[_SORT_KEY_NAME],
                }
                for invite in invites
            ]
        )
        self._adapter.batch_write(new_rows)

    def _get_user_uuid_if_applicable(self, email_address: str):
        # TODO (PD-10): "u" and check raise if user does not exist
        try:
            user = self._user_manager.get_user_by_email_address(email_address)
        except UserDoesNotExistError:
            return None
        return user.id

    def get_memberships_and_invites_for_user(
        self, user_id_or_email_address: str
    ) -> _MembershipsAndInvites:
        invites: list[Invite] = []
        teams: dict[str, TeamMembership] = {}
        memberships = self._get_membership_records(user_id_or_email_address)
        for membership in memberships:
            invite = membership.get("pending")
            if invite is None:
                membership = cast(ContextMembershipRow, membership)
                _constant, team_id, _context_id = membership[_PARTITION_KEY_NAME].split(
                    "_"
                )
                with contextlib.suppress(KeyError):
                    teams[team_id].contexts.append(
                        self._populate_context_membership(membership)
                    )
            elif invite is True:
                membership = cast(TeamMembershipRow, membership)
                invites.append(self._populate_invite(membership))
            else:
                membership = cast(TeamMembershipRow, membership)
                _constant, team_id = membership[_PARTITION_KEY_NAME].split("_")
                teams[team_id] = self._populate_team_membership(membership)

        return {"invites": invites, "teams": list(teams.values())}

    def get_invite(self, user_id_or_email_address: str, team_id: str) -> Invite:
        intermediate = self._get_user_team_record(
            user_id=user_id_or_email_address, team_id=team_id
        )
        if not intermediate:
            raise ResourceNotFoundError("Invite does not exist")
        if not intermediate["pending"]:
            raise PreconditionError("Invite is already a membership")
        metadata = self.get_team_metadata(team_id)
        if not metadata:
            raise PreconditionError("Invite found, but no team exists")
        return self._populate_invite(intermediate)

    def _get_membership_records(self, uid_or_email_address: str):
        query = QueryArgsBuilder(
            {"name": _SORT_KEY_NAME, "value": uid_or_email_address}, index_name="ByUser"
        ).begins_with(_PARTITION_KEY_NAME, f"{MEMBERSHIP_CONTROL_ROW_KEY}_")

        invite_records = list(self._adapter.query_all(query))
        invite_records = cast(
            list[TeamMembershipRow | ContextMembershipRow], invite_records
        )
        return invite_records

    def _populate_invite(self, invite: TeamMembershipRow):
        # for invite in invite_records:
        #     if not invite["pending"]:
        #         continue
        team_id = invite[_PARTITION_KEY_NAME].split("_")[-1]
        metadata = self.get_team_metadata(team_id)
        name = metadata.name if metadata else "(error)"
        try:
            requestor = self._user_manager.get_user_by_email_address(
                invite["invited_by"][1:]
            )
        except UserDoesNotExistError as e:
            raise ResourceNotFoundError("Requestor user not found") from e
        if "@" not in invite[_SORT_KEY_NAME]:
            try:
                target_user = self._user_manager.get_user_by_email_address(
                    invite[_SORT_KEY_NAME][1:]
                )
            except UserDoesNotExistError as e:
                raise ResourceNotFoundError("Target user not found") from e
            email_address = target_user.email
        else:
            email_address = invite[_SORT_KEY_NAME]
        return Invite(
            team_id,
            name,
            email_address,
            invite["date_invited"],
            requestor.name or "",
            requestor.email,
        )

    def _populate_team_membership(self, team_membership: TeamMembershipRow):
        # if team_membership["pending"]:
        #     continue
        team_id = team_membership[_PARTITION_KEY_NAME].split("_")[-1]
        metadata = self.get_team_metadata(team_id)
        name = metadata.name if metadata else "(error)"
        description = metadata.description if metadata else "error"
        return TeamMembership(name, description, team_id, team_membership["role"], [])

    def _populate_context_membership(self, context_membership: ContextMembershipRow):
        _constant, team_context_id = context_membership[_PARTITION_KEY_NAME].split(
            "_", 1
        )
        metadata = self.get_context_metadata(team_context_id)
        name = metadata.name if metadata else "(error)"
        return ContextMembership(
            name, team_context_id.split("_")[-1], context_membership["permissions"]
        )

    def promote_user_to_admin(
        self, *, team_id: str, promoter_id: str, promotee_id: str
    ):
        if promoter_id == promotee_id:
            raise InvalidInputError(
                "A user cannot promote themself to an administrator"
            )
        if not self._is_user_team_owner(user_id=promoter_id, team_id=team_id):
            raise PermissionsError(
                "Only the team owner is allowed to promote users to administrators"
            )
        self._adapter.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": _make_membership_row_partition_key(team_id),
            },
            {"name": _SORT_KEY_NAME, "value": promotee_id},
            {"role": UserTeamRole.ADMINISTRATOR},
        )

    def demote_user_to_member(self, *, team_id: str, demoter_id: str, demotee_id: str):
        if demoter_id == demotee_id:
            raise InvalidInputError("An user cannot demote themself to a member")
        if not self._is_user_team_owner(user_id=demoter_id, team_id=team_id):
            raise PermissionsError(
                "Only the team owner is allowed to demote administrators to members"
            )
        self._adapter.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": _make_membership_row_partition_key(team_id),
            },
            {"name": _SORT_KEY_NAME, "value": demotee_id},
            {"role": UserTeamRole.MEMBER},
        )

    def is_user_team_admin(self, user_id: str, team_id: str):
        user_membership = self._get_user_team_record(user_id=user_id, team_id=team_id)
        return (
            user_membership
            and user_membership["pending"] is False
            and user_membership["role"]
            in [UserTeamRole.ADMINISTRATOR, UserTeamRole.OWNER]
        )

    def _is_user_team_owner(self, *, user_id: str, team_id: str):
        user_membership = self._get_user_team_record(user_id=user_id, team_id=team_id)
        return (
            user_membership
            and user_membership["pending"] is False
            and user_membership["role"] == UserTeamRole.OWNER
        )

    def _get_user_team_record(self, *, user_id: str, team_id: str):
        result = self._adapter.read(
            {
                "name": _PARTITION_KEY_NAME,
                "value": _make_membership_row_partition_key(team_id),
            },
            {"name": _SORT_KEY_NAME, "value": user_id},
        )
        result = cast(TeamMembershipRow | None, result)
        return result

    def delete_users_from_team(
        self, member_email_addresses: list[str], team_id: str, revokee_user_id: str
    ):
        if not self.is_user_team_admin(revokee_user_id, team_id):
            raise PermissionsError(
                "User doesn't have permission to remove users from team"
            )
        deleted_users: list[str] = []
        for member_email in member_email_addresses:
            user_id = self._get_user_uuid_if_applicable(member_email)
            if self.leave_team(user_id if user_id else member_email, team_id):
                deleted_users.append(member_email)

        return deleted_users

    def deny_invite(self, user_id: str, team_id: str):
        args = QueryArgsBuilder(
            {"name": _SORT_KEY_NAME, "value": user_id}, index_name="ByUser"
        ).begins_with(_PARTITION_KEY_NAME, _make_membership_row_partition_key(team_id))
        self._adapter.query_batch_delete(args, _PARTITION_KEY_NAME)

    def leave_team(self, user_id: str, team_id: str):
        membership = self._get_user_team_record(user_id=user_id, team_id=team_id)
        if not membership:
            logger.error(
                "Attempt to leave team failed; user %s, team %s", user_id, team_id
            )
            return False
        if membership["role"] == UserTeamRole.OWNER:
            raise PermissionsError("Team owner cannot leave team")
        self.deny_invite(user_id, team_id)
        return True

    def accept_invite(self, user_id: str, team_id: str):
        # TODO: Ensure that strict_update works cause otherwise you can break into any team
        try:
            self._adapter.update(
                {
                    "name": _PARTITION_KEY_NAME,
                    "value": _make_membership_row_partition_key(team_id),
                },
                {"name": _SORT_KEY_NAME, "value": user_id},
                {"pending": False, "date_joined": get_iso_time_string()},
                strict_update=True,
            )
        except ConditionError:
            error_message = "Invite not found"
            raise PermissionsError(error_message)

    def is_user_in_team(self, user_id: str, team_id: str):
        result = self._get_user_team_record(user_id=user_id, team_id=team_id)
        return result is not None and result["pending"] is False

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

    def get_context_metadata(self, team_context_id: str):
        data = self._adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": team_context_id},
            {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
        )
        data = cast(ContextRow | None, data)
        if not data:
            return None
        return ContextMetadata(data["name"], data["description"])

    def get_contexts_for_team(self, team_id: str):
        results = list(
            self._adapter.query_all(
                QueryArgsBuilder(
                    {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
                    index_name="ByUser",
                ).begins_with(_PARTITION_KEY_NAME, f"{team_id}_")
            )
        )
        results = cast(list[ContextRow], results)
        return [
            context_row[_PARTITION_KEY_NAME].split("_")[-1] for context_row in results
        ]

    def delete_context(self, team_id: str, context_id: str):
        # TODO (PD-10): Ensure that this isn't the last remaining context
        # TODO (PD-10): What happens to all of the content associated with a context when it's deleted?
        team_context_id = f"{team_id}_{context_id}"
        # Delete the context metadata row
        self._adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": team_context_id},
            {"name": _SORT_KEY_NAME, "value": METADATA_ROW_KEY},
        )
        # Delete all context memberships
        self._adapter.query_batch_delete(
            QueryArgsBuilder(
                {
                    "name": _PARTITION_KEY_NAME,
                    "value": _make_membership_row_partition_key(team_context_id),
                }
            ).all(),
            _SORT_KEY_NAME,
        )

    def add_user_to_context(self, user_id: str, team_context_id: str):
        self._adapter.write(
            _build_context_membership(user_id=user_id, team_context_id=team_context_id)
        )

    def delete_user_from_context(self, user_id: str, team_context_id: str):
        self._adapter.delete(
            {"name": _SORT_KEY_NAME, "value": user_id},
            {"name": _PARTITION_KEY_NAME, "value": team_context_id},
        )

    def update_user_permissions_for_context(self):
        pass

    def get_user_permissions_for_team(self, user_id: str, team_id: str):
        pass

    def get_user_permissions_for_context(self, user_id: str, team_context_id: str):
        result = self._adapter.read(
            {"name": _SORT_KEY_NAME, "value": user_id},
            {"name": _PARTITION_KEY_NAME, "value": team_context_id},
        )
        result = cast(ContextMembershipRow | None, result)
        if not result:
            raise RuntimeError("Why did we get here???")
        return result["permissions"]

    def add_reddit_account_to_context(self, team_context_id: str, account_name: str):
        # Check if reddit account connection exists
        self._adapter.write(
            _build_reddit_context_row(
                team_context_id=team_context_id, reddit_account_name=account_name
            )
        )

    def delete_reddit_account_from_context(self, reddit_account_name: str):
        # TODO (PD-10): What to do with scheduled posts for reddit account?
        pass

    def validate_reddit_account_is_in_context(
        self, team_context_id: str, account_name: str
    ):
        result = self._adapter.read(
            {"name": _SORT_KEY_NAME, "value": _build_reddit_account_key(account_name)},
            {"name": _PARTITION_KEY_NAME, "value": team_context_id},
        )
        result = cast(ContextRedditAccountAssociationRow | None, result)
        return result is not None


def _generate_team_id():
    return f"t{make_short_uuid()}"


def _generate_context_id():
    return f"c{make_short_uuid()}"


def _build_team_row(
    *, creator: str, team_id: str, team_metadata: TeamMetadata
) -> TeamRow:
    return {
        _PARTITION_KEY_NAME: team_id,
        "name": team_metadata.name,
        "description": team_metadata.description,
        _SORT_KEY_NAME: METADATA_ROW_KEY,
        "creator": creator,
    }


def _build_team_membership_row(
    *,
    user_id_or_email_address: str,
    team_id: str,
    invited_by: str,
    role: UserTeamRole,
    pending: bool = False,
) -> TeamMembershipRow:
    return {
        _PARTITION_KEY_NAME: _make_membership_row_partition_key(team_id),
        _SORT_KEY_NAME: user_id_or_email_address,
        "role": role,
        "pending": pending,
        "invited_by": invited_by,
        "date_invited": get_iso_time_string(),
        "date_joined": None,
    }


def _build_context_row(
    team_context_id: str, context_metadata: ContextMetadata
) -> ContextRow:
    return {
        _PARTITION_KEY_NAME: team_context_id,
        "name": context_metadata.name,
        "description": context_metadata.description,
        _SORT_KEY_NAME: METADATA_ROW_KEY,
    }


def _build_context_membership(
    *, user_id: str, team_context_id: str, is_admin: bool = False
) -> ContextMembershipRow:
    return {
        _PARTITION_KEY_NAME: _make_membership_row_partition_key(team_context_id),
        _SORT_KEY_NAME: user_id,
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
        _PARTITION_KEY_NAME: team_context_id,
        _SORT_KEY_NAME: _build_reddit_account_key(reddit_account_name),
    }


def _build_reddit_account_key(account_name: str):
    return f"account_{account_name}"


def _make_membership_row_partition_key(team_id: str):
    return f"{MEMBERSHIP_CONTROL_ROW_KEY}_{team_id}"
