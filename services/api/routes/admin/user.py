from http import HTTPStatus
from typing import Final, Literal, TypedDict

from litestar import Request, get, put

from api.admin_controller import UserNotFoundError
from api.model import SuccessResponse
from api.router import admin_controller, get_principal
from shared.common_routing import is_admin
from shared.routing import ErrorResponse


class AdminFindEntityOrEmailResponse(TypedDict):
    id: str


@get("/admin/entity/find/{id_:str}", tags=["User"])
async def find_entity_id_or_email(
    request: Request, id_: str
) -> SuccessResponse[AdminFindEntityOrEmailResponse]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        matching_id = admin_controller.get_matching_email_or_entity_id(id_)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Not found")

    return SuccessResponse(data={"id": matching_id})


class _InnerAdminUnbanUserResponse(TypedDict):
    user: str
    status: Literal["banned", "unbanned"]


class AdminBanUnbanUserResponse(TypedDict):
    result: _InnerAdminUnbanUserResponse


# @router.authorized_route("/admin/user/ban", method=HttpMethod.PUT, authorizer=is_admin)
@put("/admin/user/{user_id:str}/ban", tags=["User"])
async def ban_user(
    request: Request, user_id: str
) -> SuccessResponse[AdminBanUnbanUserResponse]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        user_email_address = admin_controller.ban_user(user_id)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return SuccessResponse(
        data={"result": {"user": user_email_address, "status": "banned"}}
    )


# @router.authorized_route(
#     "/admin/user/unban", method=HttpMethod.PUT, authorizer=is_admin
# )
@put("/admin/user/{user_id:str}/unban", tags=["User"])
async def unban_user(
    request: Request, user_id: str
) -> SuccessResponse[AdminBanUnbanUserResponse]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        user_email_address = admin_controller.unban_user(user_id)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return SuccessResponse(
        data={"result": {"user": user_email_address, "status": "unbanned"}}
    )


ROUTES = (find_entity_id_or_email, ban_user, unban_user)
