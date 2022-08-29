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
