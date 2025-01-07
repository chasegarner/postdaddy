import logging
from typing import Final

from shared.events.account_token_rotation import RotateConnectionTokenEventPayload
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.principal import SimplePrincipal

logger: Final = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.ROTATE_CONNECTION_TOKEN: _rotate_account_connection_token,
    }


def _rotate_account_connection_token(
    context: RunnerContext,
    _principal_id: str,
    rotate_connection_token_payload: RotateConnectionTokenEventPayload,
    _event_info: EventInfo,
):
    match rotate_connection_token_payload["service"]:
        case "redgifs":
            context.redgifs_connections_accessor.rotate_refresh_token(
                SimplePrincipal(
                    rotate_connection_token_payload["entity_id"],
                    rotate_connection_token_payload["context_id"],
                ),
                rotate_connection_token_payload["username"],
            )
        case _:
            logger.error(
                "Unknown service to rotate tokens: %s (%s)",
                rotate_connection_token_payload["service"],
                rotate_connection_token_payload,
            )
            return False

    return True
