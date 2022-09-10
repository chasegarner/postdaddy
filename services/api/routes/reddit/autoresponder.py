from http import HTTPStatus

from api.router import router
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, respond


@router.authorized_route("/reddit/autoresponder", method=HttpMethod.GET)
def get_autoresponder_information(context: RequestContext, principal: Principal):
    return respond(
        HTTPStatus.OK,
        [
            {
                "account": "FredrickBear",
                "avatar": "https://i.redd.it/snoovatar/avatars/19e553f0-bef4-47a3-80b3-9c2d00c78ff8.png",
                "status_dm": True,
                "status_reply": False,
                "messages_sent": 32,
            }
        ],
    )


@router.authorized_route("/reddit/autoresponder", method=HttpMethod.PUT)
def update_autoresponder_settings(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)
