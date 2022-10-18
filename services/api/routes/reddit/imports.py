import hashlib
from http import HTTPStatus
import logging

import pytz

from api.router import get_controller, get_enc_key, router
from api.request import import_csv
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    respond,
)


logger = logging.getLogger(__name__)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.GET)
def get_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_get_csv_import_results_request(context)
    controller = get_controller(principal)

    if import_id := request.get("import_id"):
        result = controller.get_imported_posts(principal, import_id)
        if not result:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Import session does not exist")
    else:
        result = controller.get_open_import_sessions(principal)

    return respond(HTTPStatus.OK, result)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.PUT)
def check_if_import_exists(context: RequestContext, principal: Principal):
    request = import_csv.validate_check_if_import_exists(context)
    controller = get_controller(principal)

    record = controller.get_import_record(principal, request["checksum"])

    if record:
        return respond(
            HTTPStatus.OK,
            {
                "upload_date": record["upload_date"],
                "completed_date": record["completed_date"],
            },
        )

    token = f"{principal.entity_id}_{request['checksum']}"

    return respond(
        HTTPStatus.NOT_FOUND,
        {"status": "not-found", "token": encrypt_and_b64_str(token, get_enc_key())},
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
def import_posts_from_csv(context: RequestContext, principal: Principal):
    # TODO: Rate-limit this call, especially because it can be abused.

    token = context.query_params.get("token")

    if not token:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Missing upload token")

    result = decrypt_and_ub64_str(token, get_enc_key())

    parts = result.split("_")

    if len(parts) != 2:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, {"type": "bad-token"})

    if parts[0] != principal.entity_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, {"type": "bad-token"})

    logger.warn(context.body)

    controller = get_controller(principal)

    # TODO: Sum must match expected sum
    sum = hashlib.md5(context.body.encode("utf-8")).hexdigest()

    if parts[1] != sum:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, {"type": "bad-token"})

    try:
        import_results = import_csv.validate_import_csv_data(context.body)
    except import_csv.InvalidCsvHeaderError as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {"type": "csv", "missing": e.missing_keys, "unknown": e.unknown_keys},
        )
    except import_csv.NotACsvFile as e:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            {
                "type": "badcsv",
            },
        )

    controller.import_posts(principal, sum, import_results)

    return respond(
        HTTPStatus.OK,
        {"import_id": sum},
    )


@router.authorized_route("/reddit/posts/import/accept", method=HttpMethod.POST)
def accept_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_accept_csv_import_results_request(context)

    controller = get_controller(principal)

    settings = controller.get_base_settings(principal)
    timezone = settings["timezone"]

    if timezone is None:
        try:
            timezone = context.query_params["localzone"]
        except KeyError:
            raise ErrorResponse(
                HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
            )
        try:
            pytz.timezone(timezone)
        except pytz.UnknownTimeZoneError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    errors = controller.accept_imported_posts(
        principal, request["import_id"], request["posts_to_accept"], timezone
    )

    if errors:
        return respond(HTTPStatus.OK, {"errors": errors})

    return respond(HTTPStatus.OK)
