from http import HTTPStatus
import logging
from typing import Any, Final, ReadOnly, TypedDict

from pyisemail import is_email

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaApiGatewayEvent
from shared.date import get_iso_time_string
from shared.environment import require
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    Router,
    respond,
    success,
)
from shared.tc import trycast

_NOTIFICATION_EMAIL_TABLE_NAME = require("NOTIFICATION_EMAIL_TABLE_NAME")

logger: Final = logging.getLogger(__name__)
router: Final = Router(development=False, handle_exceptions=True)
table_adapter = DynamoAdapter(_NOTIFICATION_EMAIL_TABLE_NAME)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    logger.info(
        "Received request from IP %s", event["requestContext"]["http"]["sourceIp"]
    )
    try:
        response = router.run(event)
    except Exception:
        logger.exception("Unhandled exception")
        return _respond_with_error_message(
            HTTPStatus.INTERNAL_SERVER_ERROR, "An unknown error occurred"
        )

    return response


class _NotifcationEmailRequest(TypedDict):
    email: ReadOnly[str]


@router.route("/record", method=HttpMethod.POST)
def record_email(context: RequestContext):
    body = trycast(_NotifcationEmailRequest, context.body)
    if body is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing email address")

    email_address = body["email"].lower().strip()

    is_email_valid = is_email(email_address, check_dns=True)

    if not is_email_valid:
        logger.error("Email %s is not valid", email_address)
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address is not valid")

    table_adapter.write({"email": email_address, "date": get_iso_time_string()})

    return success({"recorded": email_address})


def _respond_with_error_message(
    status_code: HTTPStatus,
    error_message: str,
):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "type": "message",
        "error": error_message,
    }
    return respond(status_code, body=response_body)
