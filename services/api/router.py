import functools
from http import HTTPStatus
import logging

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
from shared.cognito import HighLevelCognitoClient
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
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender, EmailUpdater
from shared.environment import (
    get_application_stage_name,
    get_effective_application_stage_name,
    require,
)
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
from shared.routing import ErrorResponse, PrincipalRouter, RequestContext
from shared.scheduling.scheduler import PostScheduler
from shared.secret import get_secret, get_typed_secret
from shared.settings import SettingsAccessor
from shared.sqs import SqsAdapter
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

_STAGE = get_application_stage_name()
# TODO: Should not be public
IN_DEV_STAGE = _STAGE != "prod"
DOMAIN_NAME = require("DOMAIN_NAME")
_BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
_POST_TABLE_NAME = require("POST_TABLE_NAME")
_SOCIAL_ACCOUNTS_TABLE_NAME = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_SETTINGS_TABLE_NAME = require("SETTINGS_TABLE_NAME")
_REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
_CURSOR_ENC_KEY_NAME = require("CURSOR_ENC_KEY_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
# TODO: Should not be public
PENDING_AUTHORIZATIONS_TABLE_NAME = require("PENDING_AUTHORIZATIONS_TABLE_NAME")
_IMPORT_REDDIT_POST_TABLE_NAME = require("IMPORT_REDDIT_POST_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_TEAM_TABLE_NAME = require("TEAM_TABLE_NAME")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")
_INDEXING_QUEUE_URL = require("INDEXING_QUEUE_URL")
_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")
_SUBREDDIT_MANAGEMENT_TABLE_NAME = require("SUBREDDIT_MANAGEMENT_TABLE_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME = require("UC_SECRET_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_FILTER_TRACKER_TABLE_NAME = require("FILTER_TRACKER_TABLE_NAME")
_CRISP_SECRET_NAME = require("CRISP_SECRET_NAME")
_DATE_INDEX_NAME = require("DATE_INDEX_NAME")
_REDGIFS_SECRET_NAME = require("REDGIFS_SECRET_NAME")
_TIKTOK_SECRET_NAME = require("TIKTOK_SECRET_NAME")
_IMGVAULT_SECRET_NAME = require("IMGVAULT_SECRET_NAME")
_IMGUR_CLIENT_ID = require("IMGUR_CLIENT_ID")
_THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME = require(
    "THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME"
)
_OPERATION_LOCK_TABLE_NAME = require("OPERATION_LOCK_TABLE_NAME")
_CLEANUP_QUEUE_URL = require("CLEANUP_QUEUE_URL")
_MAXMIND_SECRET_NAME = require("MAXMIND_SECRET_NAME")
_CUSTOMER_ANALYTICS_TABLE_NAME = require("CUSTOMER_ANALYTICS_TABLE_NAME")
_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")
_EFFECTIVE_STAGE = get_effective_application_stage_name()
_CHURN_TABLE_NAME = require("CHURN_TABLE_NAME")
_SEND_EMAIL_QUEUE_URL = require("SEND_EMAIL_QUEUE_URL")
_APP_CONFIG_BUCKET = require("APP_CONFIG_BUCKET")
EMAIL_MARKETING_ENABLED = require("EMAIL_MARKETING_ENABLED") == "true"

logger = logging.getLogger(__name__)

get_app_config = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_app_secrets = get_secret(_CURSOR_ENC_KEY_NAME)
_enc_key = _app_secrets["key"].encode("ascii")
_hmac_secret = _app_secrets["hmac"]
crisp_key = get_secret(_CRISP_SECRET_NAME)["key"]
_redgifs_secret = get_typed_secret(_REDGIFS_SECRET_NAME, RedgifsSecret)
_tiktok_secret = get_typed_secret(_TIKTOK_SECRET_NAME, TikTokSecret)
_event_queue = SqsAdapter(_EVENT_QUEUE_URL)
_event_manager = EventManager(_event_queue, DynamoAdapter(_EVENT_TABLE_NAME))
_post_table_adapter = DynamoAdapter(_POST_TABLE_NAME)
_post_scheduler = PostScheduler(
    _post_table_adapter,
    _DATE_INDEX_NAME,
)
_reddit_secret = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_social_accounts_table_adapter = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_pending_authorizations_table_adapter = DynamoAdapter(PENDING_AUTHORIZATIONS_TABLE_NAME)
_users_table_adapter = DynamoAdapter(_USERS_TABLE_NAME)
_native_user_manager = NativeUserManager(_users_table_adapter)
_user_manager = UserManager(
    _native_user_manager, HighLevelCognitoClient(_USER_POOL_ID), _event_manager
)
_oauth_account_connection_adapter = OauthAccountConnectionAdapter(
    _pending_authorizations_table_adapter, _user_manager
)
_reddit_client = RedditClient(_reddit_secret)
_reddit_connections_accessor = RedditConnectionsAccessor(
    reddit_table_adapter=_social_accounts_table_adapter,
    base_api_endpoint=_BASE_API_ENDPOINT,
    account_connection_adapter=_oauth_account_connection_adapter,
    reddit_secret=_reddit_secret,
    reddit_client=_reddit_client,
)
_redgifs_connections_accessor = RedgifsConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_table_adapter,
    account_connection_adapter=_oauth_account_connection_adapter,
    authorizer=RedgifsAuthorizer(
        redgifs_secret=_redgifs_secret, own_base_api_endpoint=_BASE_API_ENDPOINT
    ),
)
_tiktok_adapter = TikTokAdapter(secret=_tiktok_secret, metrics_generator=use_metrics)
_tiktok_connections_accessor = TikTokConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_table_adapter,
    tiktok_adapter=_tiktok_adapter,
    authorizer=TikTokAuthorizer(
        tiktok_adapter=_tiktok_adapter,
        secret=_tiktok_secret,
        own_base_api_endpoint=_BASE_API_ENDPOINT,
    ),
    account_connection_adapter=_oauth_account_connection_adapter,
)
_imgvault_secret = get_typed_secret(_IMGVAULT_SECRET_NAME, ImgvaultSecret)
_imgvault_connecitons_accessor = ImgvaultConnectionsAccessor(
    broker_key=ImgvaultKey(_imgvault_secret["id"], _imgvault_secret["secret"]),
    social_accounts_table_adapter=_social_accounts_table_adapter,
)
_reddit_post_importer = RedditPostImporter(
    DynamoAdapter(_IMPORT_REDDIT_POST_TABLE_NAME)
)
_settings_table_adapter = DynamoAdapter(_SETTINGS_TABLE_NAME)
_settings_accessor = SettingsAccessor(_settings_table_adapter)
_flag_accessor = FlagAccessor(_settings_table_adapter)
_subscription_table_adapter = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_subscription_manager = SubscriptionManager(_subscription_table_adapter, get_app_config)
_team_manager = TeamManager(
    DynamoAdapter(_TEAM_TABLE_NAME),
    _native_user_manager,
    _event_manager,
)
_usage_manager = UsageManager(DynamoAdapter(_USAGE_TABLE_NAME))
_email_queue_adapter = SqsAdapter(_SEND_EMAIL_QUEUE_URL)
_email_sender = EmailSender(_email_queue_adapter)
_email_updater = EmailUpdater(
    _pending_authorizations_table_adapter,
    _user_manager,
    DOMAIN_NAME,
    _email_sender,
)
_indexing_table_adapter = DynamoAdapter(_INDEX_TABLE_NAME)
_indexing_sqs_adapter = SqsAdapter(_INDEXING_QUEUE_URL)
_service_token_getter = TokenGetter(_reddit_connections_accessor)
_subreddit_rules_handler = SubredditMetadataHandler(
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
_analytics_manager = AnalyticsManager(_post_table_adapter, _post_scheduler)
_subreddit_table_adapter = DynamoAdapter(_SUBREDDIT_MANAGEMENT_TABLE_NAME)
_subreddit_manager = SubredditManager(
    _subreddit_table_adapter, _subreddit_rules_handler
)
_filter_table_adapter = DynamoAdapter(_FILTER_TRACKER_TABLE_NAME)
_reddit_account_filter_tracker = CategoryFilterTracker(_filter_table_adapter, "user")
_subreddit_filter_tracker = CategoryFilterTracker(_filter_table_adapter, "subreddit")
_uc_keys = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer = UcAuthorizer(_uc_keys, _STAGE)
_content_dynamo_adapter = DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME)
_tag_manager = TagManager(_content_dynamo_adapter)
_content_manager = ContentFilesystem(
    _content_dynamo_adapter, _tag_manager, _event_manager
)
_reddit_metadata_manager = RedditMetadataManager(_content_manager)
_content_validator = RedditContentValidator(_reddit_client, _subreddit_rules_handler)
_subreddit_posts_handler = SubredditPostsHandler(
    _indexing_table_adapter,
    _indexing_sqs_adapter,
    _reddit_client,
    functools.partial(_service_token_getter.get_latest_token, "indexing"),
    allow_new_indexing=True,
    get_indexing_periods=(
        lambda: get_subreddit_posts_indexing_period(get_app_config())
    ),
)
_validation_pipeline = RedditValidationPipeline(
    _content_validator,
    FileValidator(_content_manager),
    _reddit_secret,
    _reddit_connections_accessor,
    _subreddit_posts_handler,
)
_third_party_upload_tracker_table_adapter = DynamoAdapter(
    _THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME
)
_imgur_upload_client = ImgurClient(_IMGUR_CLIENT_ID)
_imgur_uploader = UploadHandler(
    inner_uploader=_imgur_upload_client,
    provider_name="imgur",
    table_adapter=_third_party_upload_tracker_table_adapter,
)
_redgifs_uploader = RedgifsUploader()
_cursor_manager = CursorManager(_enc_key, _hmac_secret)
_content_deleter = ContentDeleter(
    DynamoAdapter(_OPERATION_LOCK_TABLE_NAME),
    SqsAdapter(_CLEANUP_QUEUE_URL),
)
_ip_resolver_secret = get_secret(_MAXMIND_SECRET_NAME)
_customer_analytics_manager = CustomerAnalyticsManager(
    DynamoAdapter(_CUSTOMER_ANALYTICS_TABLE_NAME),
    IpInfoResolver(
        _ip_resolver_secret["account_id"], _ip_resolver_secret["license_key"]
    ),
)
_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)
_lemonsqueezy_adapter = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
        metrics_generator=use_metrics,
    ),
    _subscription_table_adapter,
)
_pricing_manager = PricingManager(_lemonsqueezy_adapter, _EFFECTIVE_STAGE)
_churn_tracker = ChurnTracker(DynamoAdapter(_CHURN_TABLE_NAME), _subscription_manager)
_subreddit_autocomplete_handler = SubredditAutocompleteHandler(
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
_redditor_handler = RedditorHandler(
    _indexing_table_adapter, _indexing_sqs_adapter, allow_new_indexing=True
)


def get_enc_key():
    return _enc_key


def build_principal_from_account_connection_response(context: RequestContext):
    try:
        state = context.query_params["state"]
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


controller = _build_controller()
admin_controller = _build_admin_controller()
files_controller = _build_files_controller()
payments_controller = _build_payments_controller()
user_operations_controller = _build_user_operations_controller()
team_operations_controller = _build_team_operations_controller()
reddit_indexing_controller = _build_reddit_indexing_controller()
router = PrincipalRouter(
    make_principal_builder(_user_manager, _team_manager), development=IN_DEV_STAGE
)
