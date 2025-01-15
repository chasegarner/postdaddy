# ruff: noqa: E402, F401

import itertools
import logging
from typing import Any, Final, cast

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)

logging.getLogger("aws_embedded_metrics").setLevel(logging.WARNING)
logging.getLogger("aws_xray_sdk").setLevel(logging.ERROR)
logging.getLogger("botocore.credentials").setLevel(logging.WARNING)
logging.getLogger("codeguru_profiler_agent").setLevel(logging.WARNING)

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler
from litestar import Litestar
from litestar.openapi.config import OpenAPIConfig
from litestar.openapi.plugins import ScalarRenderPlugin
from litestar.openapi.spec import Components, SecurityScheme, Tag
from mangum import Mangum

from api.routes import content, context, payments, uploads, user
from api.routes.admin import (
    internal_analytics,
    payments as admin_payments,
    user as admin_user,
)
from api.routes.reddit import (
    account as admin_reddit_account,
    account as reddit_account,
    analytics,
    dynamic,
    imports,
    indexing,
    indexing as admin_indexing,
    posts,
    subreddits,
)
from api.routes.redgifs import account as redgifs_account
from api.routes.tiktok import account as tiktok_account
from shared.common_routing import EXCEPTION_HANDLERS
from shared.environment import get_application_stage_name
from shared.types import LambdaApiGatewayEvent, LambdaContext

_STAGE_NAME = get_application_stage_name()

if _STAGE_NAME == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

tracer: Final = Tracer(service="MainApiService")


app = Litestar(
    route_handlers=tuple(
        itertools.chain(
            content.ROUTES,
            context.ROUTES,
            # internal_analytics.ROUTES,
            # payments.ROUTES,
            # uploads.ROUTES,
            user.ROUTES,
            reddit_account.ROUTES,
            # admin.ROUTES,
            # analytics.ROUTES,
            # dynamic.ROUTES,
            # imports.ROUTES,
            # indexing.ROUTES,
            # posts.ROUTES,
            # subreddits.ROUTES,
            redgifs_account.ROUTES,
            tiktok_account.ROUTES if _STAGE_NAME != "prod" else [],
            # Admin Endpoints
            # internal_analytics.ROUTES,
            # admin_payments.ROUTES,
            # admin_user.ROUTES,
            # admin_reddit_account.ROUTES,
            # admin_indexing.ROUTES,
        )
    ),
    exception_handlers=EXCEPTION_HANDLERS,
    openapi_config=(
        OpenAPIConfig(
            title="PostDaddy API",
            description="POSTDADDY! The amazing new software application...",
            version="1.0",
            path="/scalar",
            render_plugins=[ScalarRenderPlugin()],
            tags=[
                Tag("Client Data", description="Data required for PostDaddy clients."),
                Tag("Content", "Operations for the Content Manager."),
                Tag("Reddit", "Operations related to Reddit posts and accounts."),
                Tag("RedGIFs", "Operations related to RedGIFs posts and accounts."),
                Tag("TikTok", "Operations related to TikTok posts and accounts."),
                Tag("User", "Operations related to the active user."),
                Tag(
                    "Admin",
                    "Endpoints allowing administration of PostDaddy and its users.",
                ),
            ],
            security=(
                [{"CookieAuth": []}]
                if _STAGE_NAME not in {"dev", "localstack"}
                else [
                    {"x-auth Header": []},
                    {"x-csrf Header": []},
                    {"x-refresh Header": []},
                    {"Authorization Header": []},
                ]
            ),
            components=Components(
                security_schemes=(
                    {
                        "CookieAuth": SecurityScheme(
                            type="apiKey",
                            name="auth",
                            security_scheme_in="cookie",
                            description="Cookie-based authentication using the 'auth' cookie.",
                        ),
                    }
                    if _STAGE_NAME not in {"dev", "localstack"}
                    else {
                        "x-auth Header": SecurityScheme(
                            type="apiKey", security_scheme_in="header", name="x-auth"
                        ),
                        "x-refresh Header": SecurityScheme(
                            type="apiKey", security_scheme_in="header", name="x-refresh"
                        ),
                        "x-csrf Header": SecurityScheme(
                            type="apiKey", security_scheme_in="header", name="x-csrf"
                        ),
                        "Authorization Header": SecurityScheme(
                            type="apiKey",
                            security_scheme_in="header",
                            name="Authorization",
                        ),
                    }
                ),
            ),
            random_seed=10,
        )
        if _STAGE_NAME != "prod"
        else None
    ),
)

asgi_handler = Mangum(cast(Any, app), lifespan="off")


@tracer.capture_lambda_handler
@with_lambda_profiler("MainApi")
def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )

    http_method = event["requestContext"]["http"]["method"]
    if http_method == "OPTIONS":
        return {
            "isBase64Encoded": False,
            "statusCode": 200,
            "headers": {"content-type": "application/json"},
        }

    try:
        return asgi_handler(cast(Any, event), cast(Any, context))
    except Exception:
        logger.exception("Completely unhandled exception")
        raise
