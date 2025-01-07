from collections.abc import Mapping
import contextlib
from datetime import datetime
import logging
import re
from typing import Any, Final

from marshmallow import Schema, ValidationError as MValidationError, fields, validate

from shared.date import is_in_future_with_minute_offset
from shared.reddit import SUBREDDIT_NAME_REGEX

_TRUTHY: Final = {True, "true", "1", "yes"}
_FALSY: Final = {False, "false", "0", "no", ""}

_TITLE_SIZE_LIMIT: Final = 300
_CONTENT_SIZE_LIMIT: Final = 40_000

# https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/lib/validator/validator.py#L1570
_USERNAME_REGEX: Final = re.compile(r"\A[\w-]{3,20}\Z")


logger: Final = logging.getLogger(__name__)


class DelimitedListField(fields.List):
    def __init__(self, cls_or_instance: fields.Field | type, **kwargs: Any):
        super().__init__(cls_or_instance, **kwargs)

    def _deserialize(
        self,
        value: Any,
        attr: str | None,
        data: Mapping[str, Any] | None,
        **kwargs: Any,
    ) -> list[Any]:
        try:
            return super()._deserialize(value.split(","), attr, data, **kwargs)
        except AttributeError:
            logger.error("Field %s is not a delimited list (value: %s)", attr, value)
            error_message = "Failed to parse string list"
            raise MValidationError(error_message)


class CaseInsensitiveBooleanField(fields.Boolean):
    def _deserialize(
        self,
        value: Any,
        attr: str | None,
        data: Mapping[str, Any] | None,
        **kwargs: Any,
    ):
        if isinstance(value, str):
            value = value.lower().strip()
        return super()._deserialize(value, attr, data, **kwargs)


def generic_boolean_field(*, required: bool = True):
    return CaseInsensitiveBooleanField(required=required, truthy=_TRUTHY, falsy=_FALSY)


def title_field():
    return fields.String(
        required=True, validate=validate.Length(min=1, max=_TITLE_SIZE_LIMIT)
    )


def text_content_field():
    return fields.String(
        validate=validate.Length(
            max=_CONTENT_SIZE_LIMIT, error="Post content cannot exceed {max} characters"
        ),
        allow_none=True,
        missing=lambda: None,
    )


def link_field():
    return fields.Url(schemes=["http", "https"], allow_none=True, missing=lambda: None)


class SubredditField(fields.String):
    def _deserialize(
        self,
        value: Any,
        attr: str | None,
        data: Mapping[str, Any] | None,
        **kwargs: Any,
    ):
        if isinstance(value, str):
            if value.startswith("/r/"):
                value = value[3:]
            elif value.startswith("r/"):
                value = value[2:]
            elif value.startswith("/u/"):
                value = "u_" + value[3:]
            elif value.startswith("u/"):
                value = "u_" + value[2:]
        return super()._deserialize(value, attr, data, **kwargs)


def subreddit_field():
    return SubredditField(
        required=True,
        validate=validate.Regexp(
            SUBREDDIT_NAME_REGEX, error="Subreddit name is invalid"
        ),
    )


def reddit_account_field(*, required: bool = True):
    return fields.String(
        required=required,
        validate=validate.Regexp(
            _USERNAME_REGEX, error="Reddit account name is invalid"
        ),
    )


def deletion_inverval_in_hours_field(
    field_class: type[fields.Integer], *, required: bool = True
):
    return field_class(
        required=required,
        validate=validate.Range(
            min=1,
            max=96,
            error="Can delete a minimum of {min} hours after posting and a max of {max}",
        ),
    )


def deletion_karma_threshold_field():
    return fields.Integer(
        validate=validate.Range(
            min=1, error="{min} karma is the minimum allowed for auto-deletion"
        ),
        allow_none=True,
        missing=lambda: None,
    )


def simple_comment_field(*, required: bool = True):
    return fields.String(validate=validate.Length(min=5, max=10_000), required=required)


class _CommentSchema(Schema):
    body = simple_comment_field()
    account = reddit_account_field(required=False)


def post_comments_field():
    return fields.List(
        fields.Nested(_CommentSchema),
        allow_none=True,
        missing=lambda: None,
        validate=validate.Length(
            max=1, error="Maximum comments is limited to {max} for now"
        ),
    )


def clean_data(data: dict[str, Any]):
    with contextlib.suppress(KeyError):
        data["account"] = _clean_account_name(data["account"])
    with contextlib.suppress(KeyError):
        if data["link"]:
            data["link"] = _ensure_scheme(data["link"])
    return data


def strip_strings_in_place(data: dict[str, Any]):
    # ruff: noqa: PLC0206
    for key in data:
        if isinstance(value := data[key], str):
            data[key] = value.strip()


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


def validate_scheduled_date(scheduled_date: datetime, field_name: str):
    # Validate that the time is not in the past or within 2 minutes
    if not is_in_future_with_minute_offset(scheduled_date, 2):
        error_message = "Posts must be scheduled more than 2 minutes in advance"
        raise MValidationError(error_message, field_name)

    # Validate that seconds are unused
    if scheduled_date.second != 0:
        error_message = "Posts cannot be scheduled with seconds granularity"
        raise MValidationError(error_message, field_name)

    # Validate the time is on a 5 minute boundary
    if scheduled_date.minute % 5 != 0:
        error_message = "Scheduled date must be on a 5 minute boundary"
        raise MValidationError(error_message, field_name)
