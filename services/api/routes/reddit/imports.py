import hashlib
from http import HTTPStatus
import logging

import pytz

from api.router import get_controller, get_enc_key, router
from api.request import create_standalone_post, import_csv, normalize_csv
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    respond,
    success,
)
from shared.util import make_short_uuid


logger = logging.getLogger(__name__)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.GET)
def get_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_get_csv_import_results_request(context)
    controller = get_controller(principal)

    if import_id := request.get("import_id"):

        settings = controller.get_base_settings(principal)
        timezone = settings["timezone"]

        if timezone is None:
            try:
                timezone = request["localzone"]
            except KeyError:
                raise ErrorResponse(
                    HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
                )
            try:
                pytz.timezone(timezone)
            except pytz.UnknownTimeZoneError:
                raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

        result = controller.get_imported_posts(principal, import_id, timezone)
        if not result:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Import session does not exist")
    else:
        sessions = controller.get_open_import_sessions(principal)
        return success({"sessions": sessions})

    return success(
        {"session": controller.get_import_record(principal, import_id), "posts": result}
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.PUT)
def authorize_upload(context: RequestContext, principal: Principal):
    request = import_csv.validate_authorize_upload_request(context)

    # TODO: Token should also include expiry time
    token = f"{principal.entity_id}///{request['filename']}///{request['checksum']}"

    return success(
        {"token": encrypt_and_b64_str(token, get_enc_key())},
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
def import_posts_from_csv(context: RequestContext, principal: Principal):
    # TODO: Rate-limit this call, especially because it can be abused.

    token = context.query_params.get("token")

    if not token:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Missing upload token")

    # TODO: What if the token is complete nonsense?
    result = decrypt_and_ub64_str(token, get_enc_key())

    # Using / because it's forbidden in filenames on all platforms
    parts = result.split("///")

    if len(parts) != 3:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, {"type": "bad-token"})

    if parts[0] != principal.entity_id:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {"type": "bad-token", "reason": f"{parts[0]} != {principal.entity_id}"},
        )

    controller = get_controller(principal)

    sum = hashlib.md5(context.body.encode("utf-8")).hexdigest()

    if parts[2] != sum:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, {"type": "bad-token"})

    try:
        import_results, truncated = import_csv.validate_import_csv_data(context.body)
    except normalize_csv.InvalidCsvHeaderError as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {"type": "csv", "missing": e.missing_keys, "unknown": e.unknown_keys},
        )
    except normalize_csv.BadCsvSchemaError as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, {"type": "conflict", "fields": e.conflicts}
        )
    except normalize_csv.DuplicateColumnsError as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {"type": "duplicate-columns", "duplicates": e.duplicates},
        )
    except normalize_csv.NotACsvFile as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {
                "type": "badcsv",
            },
        )

    import_id = make_short_uuid()

    controller.import_posts(principal, import_id, parts[1], import_results)

    return respond(
        HTTPStatus.OK,
        {"import_id": import_id, "truncated": truncated},
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.DELETE)
def delete_import_session(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_open_session_request(context)

    controller = get_controller(principal)
    deleted_session = controller.delete_open_import_session(
        principal, request["import_id"]
    )

    return success({"deleted": deleted_session})


@router.authorized_route("/reddit/posts/import/accept", method=HttpMethod.POST)
def accept_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_accept_csv_import_results_request(context)

    controller = get_controller(principal)

    settings = controller.get_base_settings(principal)
    timezone = settings["timezone"]

    if timezone is None:
        try:
            timezone = request["localzone"]
        except KeyError:
            raise ErrorResponse(
                HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
            )
        try:
            pytz.timezone(timezone)
        except pytz.UnknownTimeZoneError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    accepted, errors = controller.accept_imported_posts(
        principal, request["import_id"], timezone
    )

    if errors:
        return respond(
            HTTPStatus.MULTI_STATUS, {"accepted": accepted, "errors": errors}
        )

    return respond(HTTPStatus.OK)


@router.authorized_route("/reddit/posts/import/delete", method=HttpMethod.PUT)
def mark_pending_import_as_deleted(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_restore_pending_post_request(context)
    controller = get_controller(principal)

    controller.delete_imported_post(principal, request["import_id"], request["index"])

    return success({"deleted": request["index"]})


@router.authorized_route("/reddit/posts/import/restore", method=HttpMethod.PUT)
def mark_pending_import_as_restored(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_restore_pending_post_request(context)
    controller = get_controller(principal)

    controller.restore_imported_post(principal, request["import_id"], request["index"])

    return success({"restored": request["index"]})


@router.authorized_route("/reddit/posts/import/update", method=HttpMethod.PUT)
def update_pending_post(context: RequestContext, principal: Principal):
    request = create_standalone_post.validate_update_pending_post_request(context)

    controller = get_controller(principal)
    existing_post = controller.get_imported_post(
        principal, request["import_id"], request["index"]
    )

    if not existing_post:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Post does not exist.")

    try:
        post_stub = (
            create_standalone_post.create_standalone_post_from_pending_import_request(
                request["post"], existing_post
            )
        )
    except create_standalone_post.LoadError as e:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, e.errors)

    updated_post = controller.update_imported_post(
        principal, request["import_id"], request["index"], post_stub
    )

    return success({"updated": updated_post})
