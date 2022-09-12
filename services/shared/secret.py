import json
from typing import Optional, Type, TypeVar, cast

import boto3
from mypy_boto3_secretsmanager import SecretsManagerClient
from trycast import trycast  # type: ignore


T = TypeVar("T")


def get_secret(secret_name: str) -> dict[str, str]:
    if secret_value := _get_secret_impl(secret_name):
        return json.loads(secret_value)
    raise RuntimeError(f'Failed to load secret "{secret_name}"')


def get_typed_secret(secret_name: str, type_: Type[T]) -> T:
    typed_secret = trycast(type_, get_secret(secret_name))
    if typed_secret is None:
        raise RuntimeError(
            f'Format for secret named "{secret_name}" is invalid; expected type "{type_.__name__}"'
        )
    return typed_secret


def _get_secret_impl(secret_name: str):
    secret_manager_client: SecretsManagerClient = boto3.client("secretsmanager")  # type: ignore
    secret_response = secret_manager_client.get_secret_value(SecretId=secret_name)
    return cast(Optional[str], secret_response.get("SecretString"))
