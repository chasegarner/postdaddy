import abc
from dataclasses import dataclass
from typing import Final

from shared.error import PreconditionError
from shared.marketing.model import MarketingTier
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

    def is_team(self):
        # TODO: This doesn't work anymore
        return self.entity_id.startswith("t")


@dataclass(frozen=True)
class Principal(SimplePrincipal, metaclass=abc.ABCMeta):
    @property
    @abc.abstractmethod
    def spoofed(self) -> bool:
        raise NotImplementedError

    @property
    @abc.abstractmethod
    def auth_token(self) -> str:
        raise NotImplementedError

    @property
    @abc.abstractmethod
    def user(self) -> User:
        raise NotImplementedError


@dataclass(frozen=True)
class AuthenticatedPrincipal(Principal):
    _user: User
    _auth_token: str | None = None

    @property
    def spoofed(self):
        return self._auth_token is None

    @property
    def auth_token(self):
        if not self._auth_token:
            error_message = "No auth token for spoofed user"
            raise PreconditionError(error_message)
        return self._auth_token

    @property
    def user(self):
        return self._user


@dataclass(frozen=True)
class ProxyPrincipal(Principal):
    _user: User

    @property
    def spoofed(self):
        return False

    @property
    def auth_token(self):
        error_message = "No auth token available for proxy user"
        raise PreconditionError(error_message)

    @property
    def user(self):
        return self._user


@dataclass(frozen=True)
class UserIdPrincipal(SimplePrincipal):
    _user_id: str

    @property
    def user_id(self):
        return self._user_id


# TODO: This is a hack, should be removed and replaced with a better solution
POSTDADDY_USER: Final = User(
    id="postdaddy",
    email="support@postdaddy.com",
    email_verified=True,
    _name="PostDaddy Internal",
    marketing={
        "contact_id": None,
        "preferences": {
            "product_offers": False,
            "product_updates": False,
            "product_feedback": False,
        },
        "tier": MarketingTier.NONE,
    },
    banned=False,
)


POSTDADDY_PRINCIPAL: Final = ProxyPrincipal(
    "postdaddy",
    "postdaddy",
    POSTDADDY_USER,
)
