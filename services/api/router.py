import functools
from http import HTTPStatus
import logging
from typing import Final

from litestar import Request

from api.admin_controller import AdminController
from api.controller.controller import Controller
from api.controller.files_controller import FilesController
from api.controller.payments_controller import PaymentsController
from api.controller.reddit_indexing_controller import RedditIndexingController
from api.controller.team_operations_controller import TeamOperationsController
from api.controller.user_operations_controller import UserOperationsController
from api.validate import FileValidator, RedditValidationPipeline
from indexing.handlers.autocomplete import SubredditAutocompleteHandler
from indexing.handlers.redditor import RedditorHandler
from indexing.handlers.subreddits.handler import (
    SubredditMetadataHandler,
    SubredditPostsHandler,
)
from shared.analytics import AnalyticsManager
from shared.aws.cognito import HighLevelCognitoClient
from shared.aws.dynamo import DynamoAdapter
from shared.aws.secret import get_secret, get_typed_secret
from shared.aws.sqs import SqsAdapter
from shared.common_routing import make_principal_builder
from shared.config import (
    ConfigGetter,
    get_subreddit_autocomplete_indexing_period,
    get_subreddit_metadata_indexing_period,
    get_subreddit_posts_indexing_period,
)
from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer
from shared.content.uc_types import UcKeys
from shared.deletion import ContentDeleter
from shared.emails import EmailSender, EmailUpdater
from shared.environment import (
    get_application_stage_name,
    get_effective_application_stage_name,
    require,
)
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.flags import FlagAccessor
from shared.importer import RedditPostImporter
from shared.internal_analytics.customers import CustomerAnalyticsManager
from shared.internal_analytics.ip_resolver import IpInfoResolver
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.metrics import use_metrics
from shared.oauth import OauthAccountConnectionAdapter
from shared.pagination import CursorManager
from shared.payments.churn import ChurnTracker
from shared.payments.price import PricingManager
from shared.reddit.authorization import (
    RedditConnectionsAccessor,
    TokenGetter,
    has_service_tokens_for,
)
from shared.reddit.client import RedditClient, RedditSecret
from shared.reddit.file_metadata import RedditMetadataManager
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.reddit.subreddits import SubredditManager
from shared.reddit.validator import RedditContentValidator
from shared.routing import ErrorResponse
from shared.scheduling.scheduler import PostScheduler
from shared.settings import SettingsAccessor
from shared.subscription import SubscriptionManager
from shared.teams import TeamManager
from shared.thirdparty.imgur import ImgurClient
from shared.thirdparty.imgvault.api import ImgvaultKey
from shared.thirdparty.imgvault.authorizer import (
    ImgvaultConnectionsAccessor,
    ImgvaultSecret,
)
from shared.thirdparty.imgvault.uploader import DeletionInfo, ImgvaultUploader
from shared.thirdparty.redgifs.authorizer import (
    RedgifsAuthorizer,
    RedgifsConnectionsAccessor,
    RedgifsSecret,
)
from shared.thirdparty.redgifs.uploader import RedgifsUploader
from shared.tiktok.api import TikTokAdapter, TikTokSecret
from shared.tiktok.authorizer import TikTokAuthorizer, TikTokConnectionsAccessor
from shared.uploads import UploadHandler
from shared.usage import UsageManager
from shared.user import NativeUserManager, UserManager

_STAGE: Final = get_application_stage_name()
# TODO: Should not be public
IN_DEV_STAGE: Final = _STAGE != "prod"
DOMAIN_NAME: Final = require("DOMAIN_NAME")
_BASE_API_ENDPOINT: Final = require("BASE_API_ENDPOINT")
_POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_SETTINGS_TABLE_NAME: Final = require("SETTINGS_TABLE_NAME")
_REDDIT_SECRET_NAME: Final = require("REDDIT_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_USAGE_TABLE_NAME: Final = require("USAGE_TABLE_NAME")
_CURSOR_ENC_KEY_NAME: Final = require("CURSOR_ENC_KEY_NAME")
_USER_POOL_ID: Final = require("USER_POOL_ID")
# TODO: Should not be public
PENDING_AUTHORIZATIONS_TABLE_NAME: Final = require("PENDING_AUTHORIZATIONS_TABLE_NAME")
_IMPORT_REDDIT_POST_TABLE_NAME: Final = require("IMPORT_REDDIT_POST_TABLE_NAME")
_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_TEAM_TABLE_NAME: Final = require("TEAM_TABLE_NAME")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_INDEXING_QUEUE_URL: Final = require("INDEXING_QUEUE_URL")
_INDEX_TABLE_NAME: Final = require("INDEX_TABLE_NAME")
_SUBREDDIT_MANAGEMENT_TABLE_NAME: Final = require("SUBREDDIT_MANAGEMENT_TABLE_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME: Final = require("UC_SECRET_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
_FILTER_TRACKER_TABLE_NAME: Final = require("FILTER_TRACKER_TABLE_NAME")
_CRISP_SECRET_NAME: Final = require("CRISP_SECRET_NAME")
_DATE_INDEX_NAME: Final = require("DATE_INDEX_NAME")
_REDGIFS_SECRET_NAME: Final = require("REDGIFS_SECRET_NAME")
_TIKTOK_SECRET_NAME: Final = require("TIKTOK_SECRET_NAME")
_IMGVAULT_SECRET_NAME: Final = require("IMGVAULT_SECRET_NAME")
_IMGUR_CLIENT_ID: Final = require("IMGUR_CLIENT_ID")
_THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME: Final = require(
    "THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME"
)
_OPERATION_LOCK_TABLE_NAME: Final = require("OPERATION_LOCK_TABLE_NAME")
_CLEANUP_QUEUE_URL: Final = require("CLEANUP_QUEUE_URL")
_MAXMIND_SECRET_NAME: Final = require("MAXMIND_SECRET_NAME")
_CUSTOMER_ANALYTICS_TABLE_NAME: Final = require("CUSTOMER_ANALYTICS_TABLE_NAME")
_LEMONSQUEEZY_SECRET_NAME: Final = require("LEMONSQUEEZY_SECRET_NAME")
_EFFECTIVE_STAGE: Final = get_effective_application_stage_name()
_CHURN_TABLE_NAME: Final = require("CHURN_TABLE_NAME")
_SEND_EMAIL_QUEUE_URL: Final = require("SEND_EMAIL_QUEUE_URL")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
EMAIL_MARKETING_ENABLED: Final = require("EMAIL_MARKETING_ENABLED") == "true"

logger: Final = logging.getLogger(__name__)

get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_app_secrets: Final = get_secret(_CURSOR_ENC_KEY_NAME)
_enc_key: Final = _app_secrets["key"].encode("ascii")
_hmac_secret: Final = _app_secrets["hmac"]
crisp_key: Final = get_secret(_CRISP_SECRET_NAME)["key"]
_redgifs_secret: Final = get_typed_secret(_REDGIFS_SECRET_NAME, RedgifsSecret)
_tiktok_secret: Final = get_typed_secret(_TIKTOK_SECRET_NAME, TikTokSecret)
_event_queue: Final = SqsAdapter(_EVENT_QUEUE_URL)
_event_manager: Final = EventManager(_event_queue, DynamoAdapter(_EVENT_TABLE_NAME))
_post_table_adapter: Final = DynamoAdapter(_POST_TABLE_NAME)
_post_scheduler: Final = PostScheduler(
    _post_table_adapter,
    _DATE_INDEX_NAME,
)
_reddit_secret: Final = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_social_accounts_table_adapter: Final = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_pending_authorizations_table_adapter: Final = DynamoAdapter(
    PENDING_AUTHORIZATIONS_TABLE_NAME
)
_users_table_adapter: Final = DynamoAdapter(_USERS_TABLE_NAME)
_native_user_manager: Final = NativeUserManager(_users_table_adapter)
_user_manager: Final = UserManager(
    _native_user_manager, HighLevelCognitoClient(_USER_POOL_ID), _event_manager
)
_oauth_account_connection_adapter: Final = OauthAccountConnectionAdapter(
    _pending_authorizations_table_adapter, _user_manager
)
_reddit_client: Final = RedditClient(_reddit_secret)
_reddit_connections_accessor: Final = RedditConnectionsAccessor(
    reddit_table_adapter=_social_accounts_table_adapter,
    base_api_endpoint=_BASE_API_ENDPOINT,
    account_connection_adapter=_oauth_account_connection_adapter,
    reddit_secret=_reddit_secret,
    reddit_client=_reddit_client,
)
_redgifs_connections_accessor: Final = RedgifsConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_table_adapter,
    account_connection_adapter=_oauth_account_connection_adapter,
    authorizer=RedgifsAuthorizer(
        redgifs_secret=_redgifs_secret, own_base_api_endpoint=_BASE_API_ENDPOINT
    ),
)
_tiktok_adapter: Final = TikTokAdapter(
    secret=_tiktok_secret, metrics_generator=use_metrics
)
_tiktok_connections_accessor: Final = TikTokConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_table_adapter,
    tiktok_adapter=_tiktok_adapter,
    authorizer=TikTokAuthorizer(
        tiktok_adapter=_tiktok_adapter,
        secret=_tiktok_secret,
        own_base_api_endpoint=_BASE_API_ENDPOINT,
    ),
    account_connection_adapter=_oauth_account_connection_adapter,
)
_imgvault_secret: Final = get_typed_secret(_IMGVAULT_SECRET_NAME, ImgvaultSecret)
_imgvault_connecitons_accessor: Final = ImgvaultConnectionsAccessor(
    broker_key=ImgvaultKey(_imgvault_secret["id"], _imgvault_secret["secret"]),
    social_accounts_table_adapter=_social_accounts_table_adapter,
)
_reddit_post_importer: Final = RedditPostImporter(
    DynamoAdapter(_IMPORT_REDDIT_POST_TABLE_NAME)
)
_settings_table_adapter: Final = DynamoAdapter(_SETTINGS_TABLE_NAME)
_settings_accessor: Final = SettingsAccessor(_settings_table_adapter)
_flag_accessor: Final = FlagAccessor(_settings_table_adapter)
_subscription_table_adapter: Final = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_subscription_manager: Final = SubscriptionManager(
    _subscription_table_adapter, get_app_config
)
_team_manager: Final = TeamManager(
    DynamoAdapter(_TEAM_TABLE_NAME),
    _native_user_manager,
    _event_manager,
)
_usage_manager: Final = UsageManager(DynamoAdapter(_USAGE_TABLE_NAME))
_email_queue_adapter: Final = SqsAdapter(_SEND_EMAIL_QUEUE_URL)
_email_sender: Final = EmailSender(_email_queue_adapter)
_email_updater: Final = EmailUpdater(
    _pending_authorizations_table_adapter,
    _user_manager,
    DOMAIN_NAME,
    _email_sender,
)
_indexing_table_adapter: Final = DynamoAdapter(_INDEX_TABLE_NAME)
_indexing_sqs_adapter: Final = SqsAdapter(_INDEXING_QUEUE_URL)
_service_token_getter: Final = TokenGetter(_reddit_connections_accessor)
_subreddit_rules_handler: Final = SubredditMetadataHandler(
    _indexing_table_adapter,
    _indexing_sqs_adapter,
    _reddit_client,
    allow_new_indexing=True,
    get_indexing_period=(
        lambda: get_subreddit_metadata_indexing_period(get_app_config())
    ),
    get_access_token=functools.partial(
        _service_token_getter.get_latest_token, "indexing"
    ),
)
_analytics_manager: Final = AnalyticsManager(_post_table_adapter, _post_scheduler)
_subreddit_table_adapter: Final = DynamoAdapter(_SUBREDDIT_MANAGEMENT_TABLE_NAME)
_subreddit_manager: Final = SubredditManager(
    _subreddit_table_adapter, _subreddit_rules_handler
)
_filter_table_adapter: Final = DynamoAdapter(_FILTER_TRACKER_TABLE_NAME)
_reddit_account_filter_tracker: Final = CategoryFilterTracker(
    _filter_table_adapter, "user"
)
_subreddit_filter_tracker: Final = CategoryFilterTracker(
    _filter_table_adapter, "subreddit"
)
_uc_keys: Final = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer: Final = UcAuthorizer(_uc_keys, _STAGE)
_content_dynamo_adapter: Final = DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME)
_tag_manager: Final = TagManager(_content_dynamo_adapter)
_content_manager: Final = ContentFilesystem(
    _content_dynamo_adapter, _tag_manager, _event_manager
)
_reddit_metadata_manager: Final = RedditMetadataManager(_content_manager)
_content_validator: Final = RedditContentValidator(
    _reddit_client, _subreddit_rules_handler
)
_subreddit_posts_handler: Final = SubredditPostsHandler(
    _indexing_table_adapter,
    _indexing_sqs_adapter,
    _reddit_client,
    functools.partial(_service_token_getter.get_latest_token, "indexing"),
    allow_new_indexing=True,
    get_indexing_periods=(
        lambda: get_subreddit_posts_indexing_period(get_app_config())
    ),
)
_validation_pipeline: Final = RedditValidationPipeline(
    _content_validator,
    FileValidator(_content_manager),
    _reddit_secret,
    _reddit_connections_accessor,
    _subreddit_posts_handler,
)
_third_party_upload_tracker_table_adapter: Final = DynamoAdapter(
    _THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME
)
_imgur_upload_client: Final = ImgurClient(_IMGUR_CLIENT_ID)
_imgur_uploader: Final = UploadHandler(
    inner_uploader=_imgur_upload_client,
    provider_name="imgur",
    table_adapter=_third_party_upload_tracker_table_adapter,
)
_redgifs_uploader: Final = RedgifsUploader()
_cursor_manager: Final = CursorManager(_enc_key, _hmac_secret)
_content_deleter: Final = ContentDeleter(
    DynamoAdapter(_OPERATION_LOCK_TABLE_NAME),
    SqsAdapter(_CLEANUP_QUEUE_URL),
)
_ip_resolver_secret: Final = get_secret(_MAXMIND_SECRET_NAME)
_customer_analytics_manager: Final = CustomerAnalyticsManager(
    DynamoAdapter(_CUSTOMER_ANALYTICS_TABLE_NAME),
    IpInfoResolver(
        _ip_resolver_secret["account_id"], _ip_resolver_secret["license_key"]
    ),
)
_lemonsqueezy_secret: Final = get_typed_secret(
    _LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys
)
_lemonsqueezy_adapter: Final = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
        metrics_generator=use_metrics,
    ),
    _subscription_table_adapter,
)
_pricing_manager: Final = PricingManager(_lemonsqueezy_adapter, _EFFECTIVE_STAGE)
_churn_tracker: Final = ChurnTracker(
    DynamoAdapter(_CHURN_TABLE_NAME), _subscription_manager
)
_subreddit_autocomplete_handler: Final = SubredditAutocompleteHandler(
    _indexing_table_adapter,
    _indexing_sqs_adapter,
    has_indexing_account=has_service_tokens_for(
        _social_accounts_table_adapter, "indexing"
    ),
    has_sfw_indexing_account=has_service_tokens_for(
        _social_accounts_table_adapter, "indexing_sfw"
    ),
    allow_new_indexing=True,
    get_indexing_period=(
        lambda: get_subreddit_autocomplete_indexing_period(get_app_config())
    ),
)
_redditor_handler: Final = RedditorHandler(
    _indexing_table_adapter, _indexing_sqs_adapter, allow_new_indexing=True
)


def get_enc_key():
    return _enc_key


def build_principal_from_account_connection_response(request: Request):
    try:
        state = request.query_params["state"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "No state found")

    user_info = _oauth_account_connection_adapter.get_principal_for_auth_id(state)
    if not user_info:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Connection request expired or not found"
        )
    return user_info


def _redgifs_uploader_builder(access_token: str):
    return UploadHandler[str, str](
        authorization=access_token,
        inner_uploader=_redgifs_uploader,
        provider_name="redgifs",
        table_adapter=_third_party_upload_tracker_table_adapter,
    )


def _imgvault_uploader_builder(user_key: ImgvaultKey):
    return UploadHandler[ImgvaultKey, DeletionInfo](
        authorization=user_key,
        inner_uploader=ImgvaultUploader(),
        provider_name="imgvault",
        table_adapter=_third_party_upload_tracker_table_adapter,
    )


def _build_controller():
    return Controller(
        reddit_connections_accessor=_reddit_connections_accessor,
        subscription_manager=_subscription_manager,
        post_scheduler=_post_scheduler,
        usage_manager=_usage_manager,
        importer=_reddit_post_importer,
        reddit_secret=_reddit_secret,
        event_manager=_event_manager,
        analytics_manager=_analytics_manager,
        subreddit_manager=_subreddit_manager,
        content_manager=_content_manager,
        reddit_metadata_manager=_reddit_metadata_manager,
        content_validator=_content_validator,
        validation_pipeline=_validation_pipeline,
        account_filter_tracker=_reddit_account_filter_tracker,
        subreddit_filter_tracker=_subreddit_filter_tracker,
        redgifs_connections_accessor=_redgifs_connections_accessor,
        tiktok_connections_accessor=_tiktok_connections_accessor,
        imgur_uploader=_imgur_uploader,
        redgifs_uploader_builder=_redgifs_uploader_builder,
        imgvault_connections_accessor=_imgvault_connecitons_accessor,
        imgvault_uploader_builder=_imgvault_uploader_builder,
        cursor_manager=_cursor_manager,
        content_deleter=_content_deleter,
    )


def _build_files_controller():
    return FilesController(
        content_manager=_content_manager,
        cursor_manager=_cursor_manager,
        reddit_metadata_manager=_reddit_metadata_manager,
        subscription_manager=_subscription_manager,
        tag_manager=_tag_manager,
        uc_authorizer=_uc_authorizer,
        usage_manager=_usage_manager,
    )


def _build_user_operations_controller():
    return UserOperationsController(
        email_updater=_email_updater,
        flag_accessor=_flag_accessor,
        settings_accessor=_settings_accessor,
        user_manager=_user_manager,
    )


def _build_team_operations_controller():
    return TeamOperationsController(team_manager=_team_manager)


def _build_payments_controller():
    return PaymentsController(
        lemonsqueezy_adapter=_lemonsqueezy_adapter,
        pricing_manager=_pricing_manager,
        event_manager=_event_manager,
        app_config_getter=get_app_config,
        churn_tracker=_churn_tracker,
        subscription_manager=_subscription_manager,
        domain_name=DOMAIN_NAME,
        stage_name=_EFFECTIVE_STAGE,
    )


def _build_admin_controller():
    return AdminController(
        customer_analytics_manager=_customer_analytics_manager,
        user_manager=_user_manager,
        subscription_manager=_subscription_manager,
        email_sender=_email_sender,
        config_getter=get_app_config,
        domain_name=DOMAIN_NAME,
    )


def _build_reddit_indexing_controller():
    return RedditIndexingController(
        subreddit_metadata_handler=_subreddit_rules_handler,
        subreddit_posts_handler=_subreddit_posts_handler,
        subreddit_autocomplete_handler=_subreddit_autocomplete_handler,
        redditor_handler=_redditor_handler,
        settings_accessor=_settings_accessor,
    )


controller: Final = _build_controller()
admin_controller: Final = _build_admin_controller()
files_controller: Final = _build_files_controller()
payments_controller: Final = _build_payments_controller()
user_operations_controller: Final = _build_user_operations_controller()
team_operations_controller: Final = _build_team_operations_controller()
reddit_indexing_controller: Final = _build_reddit_indexing_controller()

principal_builder = make_principal_builder(_user_manager, _team_manager, _STAGE)


def get_principal(request: Request):
    # TODO (WSGI): Should this be a dep injection or middleware instead?
    try:
        return principal_builder(request)
    except Exception:
        error_message = "Unable to build principal"
        raise PreconditionError(error_message)
