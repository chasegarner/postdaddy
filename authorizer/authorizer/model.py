from dataclasses import dataclass
from enum import Enum


@dataclass
class Credentials:
    username: str
    password: str

    @classmethod
    def from_dict(cls, credentials: dict[str, object]):
        try:
            username = credentials["username"]
            password = credentials["password"]
        except KeyError:
            raise ValueError
        if not isinstance(username, str) or not isinstance(password, str):
            raise ValueError
        return cls(username, password)


@dataclass
class Tokens:
    auth: str
    refresh: str
    id: str

    def is_auth_expired(self):
        pass

    @classmethod
    def empty(cls):
        return cls("", "", "")

    @classmethod
    def from_dict(cls, cookies: dict[str, str]):
        try:
            return cls(cookies["auth"], cookies["refresh"], cookies["id"])
        except KeyError:
            raise ValueError


class ErrorCodes(str, Enum):
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    PASSWORD_TOO_SIMPLE = "PASSWORD_TOO_SIMPLE"
    ALREADY_LOGGED_IN = "ALREADY_LOGGED_IN"
    BAD_OR_MISSING_CREDENTIALS = "BAD_OR_MISSING_CREDENTIALS"
    MISSING_TOKENS = "MISSING_TOKENS"
    USERNAME_TAKEN = "USERNAME_TAKEN"
    OTHER_BAD_INPUT = "OTHER_BAD_INPUT"
    USER_NOT_PERMITTED = "USER_NOT_PERMITTED"
