from http import HTTPStatus
from typing import Optional

import pytz

from api.controller import Controller
from shared.principal import Principal
from shared.routing import ErrorResponse


def resolve_timezone(
    localzone: Optional[str], principal: Principal, controller: Controller
):
    settings = controller.get_base_settings(principal)
    timezone = settings["timezone"]

    if timezone is None:
        if localzone is None:
            raise ErrorResponse(
                HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
            )
        else:
            timezone = localzone
        try:
            pytz.timezone(timezone)
        except pytz.UnknownTimeZoneError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    return timezone
