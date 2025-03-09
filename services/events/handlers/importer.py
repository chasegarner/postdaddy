from shared.aws.dynamo import DynamoAdapter
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.importer import RedditPostImporter
from shared.principal import SimplePrincipal
from shared.teams import DeleteContextEventPayload, DeleteTeamEventPayload


def register_event_types():
    return {
        EventType.DELETE_CONTEXT: _delete_active_import_sessions_for_context,
        EventType.DELETE_TEAM: _delete_active_import_sessions_for_team,
    }


def _delete_active_import_sessions_for_team(
    context: RunnerContext,
    principal_id: str,
    delete_team_payload: DeleteTeamEventPayload,
    _event_info: EventInfo,
) -> bool:
    importer = RedditPostImporter(DynamoAdapter(context.import_reddit_post_table_name))

    for context_id in delete_team_payload["contexts"]:
        principal = SimplePrincipal(principal_id, context_id)
        sessions = importer.get_all_active_import_sessions(principal)
        for session in sessions:
            importer.delete_import_session(principal, session["import_id"])

    return True


def _delete_active_import_sessions_for_context(
    context: RunnerContext,
    principal_id: str,
    delete_context_payload: DeleteContextEventPayload,
    _event_info: EventInfo,
) -> bool:
    principal = SimplePrincipal(
        principal_id,
        delete_context_payload["context_id"],
    )
    importer = RedditPostImporter(DynamoAdapter(context.import_reddit_post_table_name))
    sessions = importer.get_all_active_import_sessions(principal)
    for session in sessions:
        importer.delete_import_session(principal, session["import_id"])

    return True
