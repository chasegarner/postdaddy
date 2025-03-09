# ruff: noqa: N815

from typing import Final, Literal, NotRequired, ReadOnly, TypedDict


class SimpleDateRange(TypedDict):
    start: ReadOnly[str]
    end: ReadOnly[NotRequired[str]]


class SocialAccountTokenRotationRecord(TypedDict):
    id: ReadOnly[str]  # aka entity_id
    sk: ReadOnly[str]  # Should be in format f"tokens_{service}_{username}
    token_expiry_date: ReadOnly[str]
    service: ReadOnly[str]
    username: ReadOnly[str]
    directive: ReadOnly[str]


TOKEN_ROTATION_DIRECTIVE: Final = "token_rotation"  # noqa: S105


ApplicationStageName = Literal["dev", "beta", "prod", "localstack"]
EffectiveApplicationStageName = Literal["dev", "beta", "prod"]


class SocialAccountConnectionUri(TypedDict):
    redirect_uri: str


class PendingScheduledPostCount(TypedDict):
    scheduled: int


class SocialAccountDeletionConfirmation(TypedDict):
    deleted: str
