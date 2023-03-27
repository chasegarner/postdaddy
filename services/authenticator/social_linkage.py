import json
import logging
import os
import time

from authenticator.client import HighLevelCognitoClient
from authenticator.model import LinkageRequest
from shared.dynamo import DynamoAdapter
from shared.events.model import generate_batch_item_failures
from shared.id_builder import VerifiedUniqueUuidBuilder
from shared.types import LambdaContext, LambdaSqsEvent
from shared.user import UserManager
from shared.util import require

_STAGE = os.environ.get("STAGE", "prod")
_CLIENT_ID = require("CLIENT_ID")
_CLIENT_SECRET = require("CLIENT_SECRET")
_TEMPORARY_AUTHORIZATION_TABLE_NAME = require("TEMPORARY_AUTHORIZATION_TABLE_NAME")
_MISC_AUTH_TABLE_NAME = require("MISC_AUTH_TABLE_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_dynamo_adapter = DynamoAdapter(_TEMPORARY_AUTHORIZATION_TABLE_NAME)
_id_builder = VerifiedUniqueUuidBuilder(DynamoAdapter(_MISC_AUTH_TABLE_NAME))
_user_manager = UserManager(DynamoAdapter(_USERS_TABLE_NAME))


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body: LinkageRequest = json.loads(record["body"])

        client = HighLevelCognitoClient(
            pool_id=body["user_pool_id"],
            client_id=_CLIENT_ID,
            client_secret=_CLIENT_SECRET,
            cognito_domain="",
            user_manager=_user_manager,
        )
        tokens = client.create_native_user_and_link_social_account(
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
