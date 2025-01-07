import logging
from typing import Final

from shared.events.computed_usage import UpdateEntityStartDateEventPayload
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType

logger: Final = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.UPDATE_ENTITY_START_DATE: _update_entity_start_date,
    }


def _update_entity_start_date(
    context: RunnerContext,
    _principal_id: str,
    update_entity_start_date_event_payload: UpdateEntityStartDateEventPayload,
    _event_info: EventInfo,
) -> bool:
    # TODO: Need to increase event runner lambda timeout...
    context.usage_reaggregator.reaggregate_scheduled_post_counts(
        update_entity_start_date_event_payload["entity_id"],
        update_entity_start_date_event_payload["date"],
    )

    return True
