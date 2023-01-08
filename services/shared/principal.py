import abc
from dataclasses import dataclass

from shared.error import PreconditionError
from shared.user import User


@dataclass(frozen=True)
class SimplePrincipal:
    entity_id: str
    context_id: str

    @property
    def id(self):
        return f"{self.entity_id}_{self.context_id}"

    @classmethod
    def from_id(cls, id_key: str):
        entity_id, context_id = id_key.split("_")
        return cls(entity_id, context_id)


@dataclass(frozen=True)
class Principal(SimplePrincipal, metaclass=abc.ABCMeta):
    user: User

    @abc.abstractproperty
    def spoofed(self) -> bool:
        raise NotImplementedError

    @abc.abstractproperty
    def auth_token(self) -> str:
        raise NotImplementedError

    @property
    def user_id(self):
        return self.user.id


@dataclass(frozen=True)
class AuthenticatedPrincipal(Principal):
    _auth_token: str

    @property
    def spoofed(self):
        return False

    @property
    def auth_token(self):
        return self._auth_token


@dataclass(frozen=True)
class ProxyPrincipal(Principal):
    _spoofed: bool

    @property
    def spoofed(self):
        return self._spoofed

    @property
    def auth_token(self):
        raise PreconditionError("No auth token available for proxy user")
