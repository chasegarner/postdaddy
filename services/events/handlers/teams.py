from shared.events.account import EmailVerifiedEventPayload
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.teams import InviteEventPayload


def register_event_types():
    return {
        EventType.CONFIRM_EMAIL: _convert_email_invites_to_uuid_invites,
        EventType.SEND_INVITE: _send_email_to_invitee,
    }


def _convert_email_invites_to_uuid_invites(
    context: RunnerContext,
    _principal_id: str,
    confirm_email_record: EmailVerifiedEventPayload,
    _event_info: EventInfo,
) -> bool:
    context.team_manager.link_invites_to_account(confirm_email_record["email_address"])
    return True


def _send_email_to_invitee(
    context: RunnerContext,
    _principal_id: str,
    invite_event: InviteEventPayload,
    _event_info: EventInfo,
) -> bool:
    invite = context.team_manager.get_invite(
        invite_event["app_user_id_or_email"], invite_event["team_id"]
    )
    # ruff: noqa: SIM103
    if not invite:
        return False
    # context.email_sender.send_email(
    #     "TeamInvitation",
    #     invite.invitee_email_address,
    #     f"Invite to join team {invite.requesting_team_name}",
    #     f'You\'ve been invited by {invite.requestor_name} to join team "{invite.requesting_team_name}" in PostDaddy, the most powerful scheduler and social media manager for Reddit! You can accept or deny this request on your team memberships page: ...',
    # )
    return True
