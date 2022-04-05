import contextlib
from datetime import datetime, timedelta, timezone
import re
from typing import Any, TypedDict, Union, cast

from marshmallow import (
    fields,
    # post_load,
    pre_load,
    Schema,
    ValidationError as MValidationError,
    validate,
    validates,
    validates_schema,
)

from shared.error import ValidationError
from shared.model import generate_id, PostStatus, StandalonePost, StandalonePostContent
from shared.routing import RequestContext
from shared.user import User
from shared.util import get_iso_time_string, require


APP_ID = require("APP_ID")

# https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/lib/validator/validator.py#L1570
_USERNAME_REGEX = re.compile(r"\A[\w-]{3,20}\Z")
_TITLE_SIZE_LIMIT = 300
_CONTENT_SIZE_LIMIT = 40_000

_SUBREDDIT_NAME_SIZE_MIN = 2
_SUBREDDIT_NAME_SIZE_MAX = 21

_TRUTHY = {True, "true", "TRUE", "True"}
_FALSY = {False, "false", "FALSE", "False"}


class _InternalContentMixin(TypedDict, total=False):
    content: str
    link: str


class _CreatePostRequestPayload(_InternalContentMixin):
    title: str
    subreddit: str
    send_replies_to_inbox: bool
    nsfw: bool
    spoilers: bool
    original_content: bool


class _TeamMixin(TypedDict, total=False):
    team: str


class CreatePostRequest(_TeamMixin):
    account: str
    scheduled_date: datetime
    content: _CreatePostRequestPayload


class _InnerStandalonePostRequest(Schema):
    title = fields.Str(
        required=True, validate=validate.Length(min=1, max=_TITLE_SIZE_LIMIT)
    )
    content = fields.Str(
        validate=validate.Length(
            max=_CONTENT_SIZE_LIMIT, error="Post content cannot exceed {max} characters"
        ),
    )
    link = fields.Url(schemes=["http", "https"])
    subreddit = fields.Str(
        required=True,
        validate=validate.Length(
            min=_SUBREDDIT_NAME_SIZE_MIN, max=_SUBREDDIT_NAME_SIZE_MAX
        ),
    )
    send_replies_to_inbox = fields.Boolean(required=True, truthy=_TRUTHY, falsy=_FALSY)
    nsfw = fields.Boolean(required=True, truthy=_TRUTHY, falsy=_FALSY)
    spoilers = fields.Boolean(required=True, truthy=_TRUTHY, falsy=_FALSY)
    original_content = fields.Boolean(required=True, truthy=_TRUTHY, falsy=_FALSY)

    @pre_load
    def clean_data(
        self,
        data: Union[dict[str, Any], list[Any], str, int, bool, None],
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, dict):
            raise MValidationError("Improper format")
        _strip_strings(data)
        with contextlib.suppress(KeyError):
            data["subreddit"] = _clean_subreddit_name(data["subreddit"])
        with contextlib.suppress(KeyError):
            data["account"] = _clean_account_name(data["account"])
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content or link but not both
        if data.get("content") and data.get("link"):
            raise MValidationError(
                "Post may contain text content or a link, but not both", "link"
            )
        if not (data.get("content") or data.get("link")):
            raise MValidationError(
                "Post must contain text content or a link; neither specified", "content"
            )
        return data


class _CreateStandalonePostRequestSchema(Schema):
    account = fields.Str(
        required=True,
        validate=validate.Regexp(
            _USERNAME_REGEX, error="Reddit account name is invalid"
        ),
    )
    team = fields.Str()
    scheduled_date = fields.DateTime(required=True)
    content = fields.Nested(_InnerStandalonePostRequest, required=True)

    @validates("scheduled_date")
    def validate_scheduled_date(self, scheduled_date: datetime):
        # Validate that the time is not in the past or within 10 minutes
        now = datetime.utcnow()
        now = now.replace(tzinfo=timezone.utc)
        if scheduled_date <= now + timedelta(minutes=10):
            raise MValidationError(
                "Posts must be scheduled more than 10 minutes in advance"
            )

        # Validate that seconds are unused
        if scheduled_date.second != 0:
            raise MValidationError("Posts cannot be scheduled with seconds granularity")

        # Validate the time is on a 5 minute boundary
        if scheduled_date.minute % 5 != 0:
            raise MValidationError("Scheduled date must be on a 5 minute boundary")


def _strip_strings(data: dict[str, Any]):
    for key in data.keys():
        if isinstance(value := data[key], str):
            data[key] = value.strip()


def _clean_subreddit_name(name: str):
    try:
        name = name.replace("/r/", "")
        return name.replace("r/", "")
    except AttributeError:
        return name


def _clean_account_name(name: str):
    try:
        name = name.replace("/u/", "")
        return name.replace("u/", "")
    except AttributeError:
        return name


# @beartype
def validate_standalone_post_request(context: RequestContext):
    try:
        return cast(
            CreatePostRequest, _CreateStandalonePostRequestSchema().load(context.body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def create_standalone_post_from_request(the_post: CreatePostRequest, user: User):
    # TODO: Validate user is a member of the specified team, if one exists
    team_id = the_post.get("team", user.id)
    current_date = get_iso_time_string()
    post_content = the_post["content"]
    return StandalonePost(
        id=generate_id(),
        app_id=APP_ID,
        team_id=team_id,
        account=the_post["account"],
        contents=StandalonePostContent(
            title=post_content["title"],
            content=post_content.get("content"),
            link=post_content.get("link"),
            subreddit=post_content["subreddit"],
            send_replies_to_inbox=post_content["send_replies_to_inbox"],
            spoilers=post_content["spoilers"],
            nsfw=post_content["nsfw"],
            original_content=post_content["original_content"],
            flair=None,
        ),
        scheduled_date=get_iso_time_string(the_post["scheduled_date"]),
        status=PostStatus.SCHEDULED,
        date_created=current_date,
        created_by=user.id,
        date_updated=current_date,
        last_updated_by=user.id,
        posted_date=None,
    )


class LoadError(ValueError):
    def __init__(self, errors: Union[dict[str, Any], list[str], str]):
        self.errors = errors
