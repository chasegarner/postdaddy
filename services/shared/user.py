from dataclasses import dataclass
from http import HTTPStatus
import logging
from typing import Optional

import boto3
from botocore import exceptions
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient

from shared.error import ErrorResponse


logger = logging.getLogger(__name__)


@dataclass
class User:

    id: str
    auth_token: str
    app_id: str
    email: str
    email_verified: bool
    name: Optional[str] = None

    @property
    def app_team_id(self):
        return f"{self.app_id}_{self.id}"

    @property
    def unprefixed_id(self):
        return self.id[1:]

    @classmethod
    def from_id(cls, id: str, app_id: str):
        return cls(id, "", app_id, "", False)

    @classmethod
    def empty(cls):
        return cls("", "", "", "", False)


def get_authorized_user(app_id: str, cookies: dict[str, str]):
    user_info = _get_user_info(cookies)

    attributes = user_info["UserAttributes"]
    flattened_attributes = {item["Name"]: item.get("Value", "") for item in attributes}

    try:
        authorized_user = User(
            "u" + flattened_attributes["sub"],
            cookies["auth"],
            app_id,
            flattened_attributes["email"],
            flattened_attributes.get("email_verified") == "true",
            flattened_attributes.get("name"),
        )
    except KeyError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Failed to resolve attributes for the current user",
        )

    return authorized_user


def _get_user_info(cookies: dict[str, str]):
    if not (auth_token := cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
    try:
        response = client.get_user(AccessToken=auth_token)
    except Exception as e:
        logger.exception("Failed to lookup user")
        raise e
    return response


def update_user_attributes(auth_token: str, attributes: dict[str, str]):
    client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
    return client.update_user_attributes(AccessToken=auth_token, UserAttributes=(_to_long_form_dict(attributes)))  # type: ignore


def update_user_password(auth_token: str, previous_password: str, new_password: str):
    client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
    try:
        return client.change_password(
            PreviousPassword=previous_password,
            ProposedPassword=new_password,
            AccessToken=auth_token,
        )
    except (
        client.exceptions.InvalidPasswordException,
        exceptions.ParamValidationError,
    ):
        # TODO: ParamValidationError can also mean fields are missing
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Password too simple")
    except client.exceptions.NotAuthorizedException:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Old password is incorrect")
    except client.exceptions.LimitExceededException:
        raise ErrorResponse(
            HTTPStatus.TOO_MANY_REQUESTS,
            "Too many password change requests in too short a period of time",
        )
    except Exception:
        logger.exception("An unhandled error occurred while updating a user's password")
        raise
        # raise ErrorResponse(
        #     HTTPStatus.BAD_REQUEST, f"Another error with the password: {e}"
        # )


def _to_long_form_dict(normal_dict: dict[str, str]):
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]
