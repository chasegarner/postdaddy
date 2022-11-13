from dataclasses import dataclass

from shared.user import User


@dataclass(frozen=True)
class StaticPrincipal:
    entity_id: str
    context_id: str

    @property
    def id_key(self):
        return f"{self.entity_id}_{self.context_id}"

    @classmethod
    def from_compound_key(cls, key: str):
        parts = key.split("_")
        if len(parts) != 2:
            raise ValueError("Bad principal key format")
        return cls(parts[0], parts[1])


@dataclass(frozen=True)
class Principal(StaticPrincipal):
    user: User

    @property
    def user_id(self):
        return self.user.id
