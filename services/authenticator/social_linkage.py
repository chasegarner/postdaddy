import json
import logging
import os
import time
from typing import TYPE_CHECKING, Final

from authenticator.auth import AuthSpecificHighLevelCognitoClient, UserSignUpManager
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent
from shared.environment import require
from shared.events.model import generate_batch_item_failures
from shared.id_builder import VerifiedUniqueUuidBuilder
from shared.user import NativeUserManager

if TYPE_CHECKING:
    from authenticator.model import LinkageRequest


_STAGE: Final = os.environ.get("STAGE", "prod")
_CLIENT_ID: Final = require("CLIENT_ID")
_CLIENT_SECRET: Final = require("CLIENT_SECRET")
_TEMPORARY_AUTHORIZATION_TABLE_NAME: Final = require(
    "TEMPORARY_AUTHORIZATION_TABLE_NAME"
)
_MISC_AUTH_TABLE_NAME: Final = require("MISC_AUTH_TABLE_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_dynamo_adapter: Final = DynamoAdapter(_TEMPORARY_AUTHORIZATION_TABLE_NAME)
_id_builder: Final = VerifiedUniqueUuidBuilder(DynamoAdapter(_MISC_AUTH_TABLE_NAME))
_native_user_manager: Final = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))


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
        )
        user_id = _id_builder.get_unique_id()
        tokens = user_manager.sign_up_with_socials(
            body["email_address"], body["federated_username"], user_id
        )

        _dynamo_adapter.write(
            {
                "auth_id": f'fl-{body["token"]}',
                "auth": tokens.auth,
                "refresh": tokens.refresh,
                "email_address": body["email_address"],
                "user_id": user_id,
                "ttl": int(time.time()) + 20,
            }
        )

    return generate_batch_item_failures(failures)
