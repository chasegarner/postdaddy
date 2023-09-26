import json
import logging
import os
import time

from authenticator.auth import AuthSpecificHighLevelCognitoClient, UserSignUpManager
from authenticator.model import LinkageRequest
from shared.config import RootConfig, get_main_configuration
from shared.dynamo import DynamoAdapter
from shared.events.model import generate_batch_item_failures
from shared.id_builder import VerifiedUniqueUuidBuilder
from shared.marketing.active_campaign import ActiveCampaignAdapter
from shared.marketing.contacts import ContactManager
from shared.secret import get_optional_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.user import NativeUserManager
from shared.util import require

_STAGE = os.environ.get("STAGE", "prod")
_CLIENT_ID = require("CLIENT_ID")
_CLIENT_SECRET = require("CLIENT_SECRET")
_TEMPORARY_AUTHORIZATION_TABLE_NAME = require("TEMPORARY_AUTHORIZATION_TABLE_NAME")
_MISC_AUTH_TABLE_NAME = require("MISC_AUTH_TABLE_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_ACTIVE_CAMPAIGN_SECRET_NAME = require("ACTIVE_CAMPAIGN_SECRET_NAME")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_dynamo_adapter = DynamoAdapter(_TEMPORARY_AUTHORIZATION_TABLE_NAME)
_id_builder = VerifiedUniqueUuidBuilder(DynamoAdapter(_MISC_AUTH_TABLE_NAME))
_native_user_manager = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))
_app_config: RootConfig = get_main_configuration()
_active_campaign_secret = get_optional_secret(_ACTIVE_CAMPAIGN_SECRET_NAME)
if _active_campaign_secret and _STAGE == "prod":
    _active_campaign_adapter = ActiveCampaignAdapter(
        _active_campaign_secret["account_name"], _active_campaign_secret["key"]
    )
else:
    _active_campaign_adapter = None
_contact_manager = ContactManager(
    _active_campaign_adapter, lambda: get_app_config()["marketing"]
)


def get_app_config():
    global _app_config  # noqa: PLW0603
    _app_config = get_main_configuration()
    return _app_config


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body: LinkageRequest = json.loads(record["body"])

        user_manager = UserSignUpManager(
            _native_user_manager,
            AuthSpecificHighLevelCognitoClient(
                pool_id=body["user_pool_id"],
                client_id=_CLIENT_ID,
                client_secret=_CLIENT_SECRET,
                cognito_domain="",
            ),
            _contact_manager,
        )
        tokens = user_manager.sign_up_with_socials(
            body["email_address"], body["federated_username"], _id_builder
        )

        _dynamo_adapter.write(
            {
                "auth_id": f'fl-{body["token"]}',
                "auth": tokens.auth,
                "refresh": tokens.refresh,
                "ttl": int(time.time()) + 20,
            }
        )

    return generate_batch_item_failures(failures)
