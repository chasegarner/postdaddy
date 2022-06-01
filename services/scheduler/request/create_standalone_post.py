import contextlib
from datetime import datetime, timedelta, timezone
from typing import Any, NamedTuple, Optional, TypedDict, Union, cast

from marshmallow import (
    fields,
    pre_load,
    Schema,
    ValidationError as MValidationError,
    validates,
    validates_schema,
)

from . import shared as shared_fields
from shared.error import ValidationError
from shared.model import DeletionOptions, StandalonePostContent
from shared.routing import RequestContext
from shared.user import User
from shared.util import get_iso_time_string, require


APP_ID = require("APP_ID")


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


class _DeletionOptionsOptional(TypedDict, total=False):
    karma_threshold: int


class _DeletionOptions(_DeletionOptionsOptional):
    interval_in_hours: int


class _CreatePostRequestOptional(TypedDict, total=False):
    deletion_options: _DeletionOptions


class CreatePostRequest(_CreatePostRequestOptional):
    account: str
    scheduled_date: datetime
    content: _CreatePostRequestPayload


class InnerStandalonePostRequestSchema(Schema):
    title = shared_fields.title_field()
    content = shared_fields.content_field()
    link = shared_fields.link_field()
    subreddit = shared_fields.subreddit_field
    send_replies_to_inbox = shared_fields.generic_boolean_field()
    nsfw = shared_fields.generic_boolean_field()
    spoilers = shared_fields.generic_boolean_field()
    original_content = shared_fields.generic_boolean_field()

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
        with contextlib.suppress(KeyError):
            data["link"] = _ensure_scheme(data["link"])
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content or link but not both
        if data.get("content") and data.get("link"):
            raise MValidationError(
                "Post may contain text content or a link, but not both", "link"
            )
        return data


class _DeletionOptionsSchema(Schema):
    interval_in_hours = shared_fields.deletion_inverval_in_hours_field()
    karma_threshold = shared_fields.deletion_karma_threshold_field()


class _CreateStandalonePostRequestSchema(Schema):
    account = shared_fields.reddit_account_field()
    scheduled_date = fields.DateTime(required=True)
    content = fields.Nested(InnerStandalonePostRequestSchema, required=True)
    deletion_options = fields.Nested(_DeletionOptionsSchema, required=False)

    @validates("scheduled_date")
    def validate_scheduled_date(self, scheduled_date: datetime):
        # Validate that the time is not in the past or within 10 minutes
        now = datetime.utcnow()
        now = now.replace(tzinfo=timezone.utc, second=0, microsecond=0)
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
        return name.replace(
            "r/", ""
        ).lower()  # TODO: This doesn't preserve proper capitalization.
    except AttributeError:
        return name


def _clean_account_name(name: str):
    try:
        name = name.replace("/u/", "")
        return name.replace("u/", "")
    except AttributeError:
        return name


def _ensure_scheme(url: str):
    if not url.startswith(("http://", "https://")):
        return f"https://{url}"
    return url


# @beartype
def validate_standalone_post_request(context: RequestContext):
    try:
        validated_body = cast(
            CreatePostRequest, _CreateStandalonePostRequestSchema().load(context.body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


StandalonePostResult = NamedTuple(
    "StandalonePostResult",
    [
        ("content", StandalonePostContent),
        ("scheduled_date", str),
        ("account", str),
        ("deletion_options", Optional[DeletionOptions]),
    ],
)


def create_standalone_post_from_request(the_post: CreatePostRequest, user: User):
    post_content = the_post["content"]

    content = StandalonePostContent(
        title=post_content["title"],
        content=post_content.get("content"),
        link=post_content.get("link"),
        subreddit=post_content["subreddit"],
        send_replies_to_inbox=post_content["send_replies_to_inbox"],
        spoilers=post_content["spoilers"],
        nsfw=post_content["nsfw"],
        original_content=post_content["original_content"],
        flair=None,
    )

    options = the_post.get("deletion_options")
    deletion_options = (
        None
        if options is None
        else DeletionOptions(
            options["interval_in_hours"], options.get("karma_threshold")
        )
    )

    return StandalonePostResult(
        content,
        get_iso_time_string(the_post["scheduled_date"]),
        the_post["account"],
        deletion_options,
    )


class LoadError(ValueError):
    def __init__(self, errors: Union[dict[str, Any], list[str], str]):
        self.errors = errors
