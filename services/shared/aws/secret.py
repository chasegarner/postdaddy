import json
from typing import TYPE_CHECKING, TypeVar, cast

import boto3

from shared.tc import trycast

if TYPE_CHECKING:
    from mypy_boto3_secretsmanager import SecretsManagerClient


T = TypeVar("T")


def get_optional_secret(secret_name: str) -> dict[str, str] | None:
    if secret_value := _get_secret_impl(secret_name, ignore_permissions=True):
        return json.loads(secret_value)
    return None


def get_secret(secret_name: str) -> dict[str, str]:
    secret = get_optional_secret(secret_name)
    if not secret:
        error_message = f'Failed to load secret "{secret_name}"'
        raise RuntimeError(error_message)
    return secret


def get_typed_secret(secret_name: str, type_: type[T]) -> T:
    typed_secret = trycast(type_, get_secret(secret_name))
    if typed_secret is None:
        error_message = f'Format for secret named "{secret_name}" is invalid; expected type "{type_.__name__}"'
        raise RuntimeError(error_message)
    return typed_secret


def get_optional_typed_secret(secret_name: str, type_: type[T]) -> T | None:
    secret = get_optional_secret(secret_name)
    if not secret:
        return None
    typed_secret = trycast(type_, secret)
    if typed_secret is None:
        error_message = f'Format for secret named "{secret_name}" is invalid; expected type "{type_.__name__}"'
        raise RuntimeError(error_message)
    return typed_secret


def _get_secret_impl(secret_name: str, *, ignore_permissions: bool = False):
    secret_manager_client: SecretsManagerClient = boto3.client("secretsmanager")
    try:
        secret_response = secret_manager_client.get_secret_value(SecretId=secret_name)
    except secret_manager_client.exceptions.ResourceNotFoundException:
        return None
    except secret_manager_client.exceptions.ClientError as e:
        if (
            ignore_permissions
            and e.response["Error"]["Code"] == "AccessDeniedException"
        ):
            return None
        raise
    return cast(str | None, secret_response.get("SecretString"))
