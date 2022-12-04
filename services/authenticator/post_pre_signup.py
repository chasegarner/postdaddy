import json
import logging
import os

from authenticator.client import HighLevelCognitoClient
from authenticator.model import LinkageRequest
from shared.events.model import generate_batch_item_failures
from shared.types import LambdaContext, LambdaSqsEvent


_STAGE = os.environ.get("STAGE", "prod")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body: LinkageRequest = json.loads(record["body"])

        client = HighLevelCognitoClient(
            pool_id=body["user_pool_id"],
            client_id="",
            client_secret="",
            cognito_domain="",
        )
        client.link_social_account(body["email_address"], body["federated_username"])

    return generate_batch_item_failures(failures)
