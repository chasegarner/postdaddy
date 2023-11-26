from shared.error import LimitError
from shared.principal import Principal
from shared.teams import TeamManager, TeamMetadata
from shared.user import User
from shared.util import get_gravitar


class TeamOperationsController:
    def __init__(self, *, team_manager: TeamManager):
        self._team_manager = team_manager

    def _can_create_team(self):
        return True

    def create_team(self, principal: Principal, name: str, description: str):
        # Should this logic (checking subscriptions) be one level up? (yes)
        if not self._can_create_team():
            error_message = "User cannot create a new team"
            raise LimitError(error_message)
        return self._team_manager.create_new_team(
            principal.user.id, TeamMetadata(name, description)
        )

    def update_team(
        self,
        user: User,
        team_id: str,
        name: str | None,
        description: str | None,
    ):
        self._team_manager.update_team_metadata(user.id, team_id, name, description)

    def get_users_in_team(self, user: User, team_id: str):
        records = self._team_manager.get_team_users(team_id, user.id)
        return [
            {
                "name": record.name if not record.pending else "",
                "email": record.email,
                "image": get_gravitar(record.email) if not record.pending else "",
                "confirmed": not record.pending,
                "role": record.role,
                "id": record.id,
            }
            for record in records
        ]

    def delete_team(self, user: User, team_id: str):
        return self._team_manager.delete_team(user.id, team_id)

    def invite_users_to_team(
        self,
        principal: Principal,
        email_addresses: list[str],
        team_id: str,
        contexts: list[str],
    ):
        return self._team_manager.invite_users_to_team(
            principal.entity_id, email_addresses, team_id, contexts, principal.user.id
        )

    def delete_users_from_team(self, user: User, emails: list[str], team_id: str):
        return self._team_manager.delete_users_from_team(emails, team_id, user.id)

    def promote_user_to_admin(self, user: User, team_id: str, promotee_user_id: str):
        return self._team_manager.promote_user_to_admin(
            team_id=team_id, promoter_id=user.id, promotee_id=promotee_user_id
        )

    def demote_user_to_member(self, user: User, team_id: str, demotee_user_id: str):
        return self._team_manager.demote_user_to_member(
            team_id=team_id, demoter_id=user.id, demotee_id=demotee_user_id
        )

    def accept_team_invite(self, user: User, team_id: str):
        self._team_manager.accept_invite(user.id, team_id)

    def deny_team_invite(self, user: User, team_id: str):
        self._team_manager.deny_invite(user.id, team_id)

    def leave_team(self, user: User, team_id: str):
        self._team_manager.leave_team(user.id, team_id)

    def get_memberships_and_invites(self, user: User, override_id: str | None):
        all_associations = self._team_manager.get_memberships_and_invites_for_user(
            override_id if override_id else user.id
        )
        memberships = all_associations["teams"]
        invites = all_associations["invites"]
        return {
            "memberships": [
                {
                    "name": membership.team_name,
                    "id": membership.team_id,
                    "description": membership.team_description,
                    "role": membership.user_role,
                    "contexts": [
                        {"name": context.context_name, "id": context.context_id}
                        for context in membership.contexts
                    ],
                }
                for membership in memberships
            ],
            "invites": [
                {
                    "name": invite.requesting_team_name,
                    "id": invite.requesting_team_id,
                    "requestor_name": invite.requestor_name,
                    "requestor_email": invite.requestor_email,
                    "date_invited": invite.date_invited,
                }
                for invite in invites
            ],
        }
