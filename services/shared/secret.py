import json

import boto3
from mypy_boto3_secretsmanager import SecretsManagerClient


def get_secret(secret_id: str) -> dict[str, str]:
    secret_manager_client: SecretsManagerClient = boto3.client("secretsmanager")  # type: ignore
    secret_response = secret_manager_client.get_secret_value(SecretId=secret_id)
    secret_value = secret_response.get("SecretString")
    if secret_value:
        return json.loads(secret_value)
    raise RuntimeError(f'Failed to load secret "{secret_id}"')
