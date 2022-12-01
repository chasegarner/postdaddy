import abc
from dataclasses import dataclass
from typing import Optional

from shared.error import PreconditionError
from shared.user import StaticUser, User


@dataclass(frozen=True)
class Principal(metaclass=abc.ABCMeta):
    entity_id: str
    context_id: str

    @property
    def id_key(self):
        return f"{self.entity_id}_{self.context_id}"

    @abc.abstractproperty
    def user_id(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def email(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def email_verified(self) -> bool:
        raise NotImplementedError

    @abc.abstractproperty
    def auth_token(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def name_of_user(self) -> Optional[str]:
        raise NotImplementedError

    @abc.abstractmethod
    def can_spoof(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def is_spoofed(self) -> bool:
        raise NotImplementedError

    @classmethod
    def from_compound_key(cls, key: str):
        parts = key.split("_")
        if len(parts) != 2:
            raise ValueError("Bad principal key format")
        return cls(parts[0], parts[1])


_STATIC_USER_ERROR_MESSAGE = (
    "Cannot get the properties of a statically constructed user"
)


@dataclass(frozen=True)
class StaticPrincipal(Principal):
    _user: StaticUser

    @property
    def user_id(self):
        return self._user.id

    @property
    def email(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)

    @property
    def email_verified(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)

    @property
    def auth_token(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)

    @property
    def name_of_user(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)

    def can_spoof(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)

    def is_spoofed(self):
        raise PreconditionError(_STATIC_USER_ERROR_MESSAGE)


@dataclass(frozen=True)
class AuthenticatedPrincipal(Principal):
    _user: User

    @property
    def user_id(self):
        return self._user.id

    @property
    def email(self):
        return self._user.email

    @property
    def email_verified(self):
        return self._user.email_verified

    @property
    def auth_token(self):
        return self._user.auth_token

    @property
    def name_of_user(self):
        return self._user.name

    def can_spoof(self):
        return self._user.can_spoof()

    def is_spoofed(self):
        return self._user.spoofed
