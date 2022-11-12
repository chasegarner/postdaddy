from dataclasses import dataclass

from shared.user import User


@dataclass(frozen=True)
class Principal:
    entity_id: str
    user: User
    context_id: str = "PERSONAL"

    @property
    def user_id(self):
        return self.user.id

    @property
    def id_key(self):
        return f"{self.entity_id}_{self.context_id}"
