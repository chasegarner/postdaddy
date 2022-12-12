# from http import HTTPStatus

from api.router import get_controller, router
from shared.common_routing import require_verified_email
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/content/upload/get-link", method=HttpMethod.GET)
@require_verified_email
def get_signed_upload_url(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    params = controller.get_signed_upload_url_params(principal)
    return success({"params": params})
