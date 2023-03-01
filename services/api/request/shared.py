import contextlib
from datetime import datetime
import re
from typing import Any, Mapping, Optional, Type

from marshmallow import fields, Schema, validate, ValidationError as MValidationError

from shared.util import is_in_future_with_minute_offset


_TRUTHY = {True, "true", 1, "1", "yes"}
_FALSY = {False, "false", 0, "0", "no", ""}

_SUBREDDIT_NAME_SIZE_MIN = 3
_SUBREDDIT_NAME_SIZE_MAX = 21

_TITLE_SIZE_LIMIT = 300
_CONTENT_SIZE_LIMIT = 40_000

# https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/lib/validator/validator.py#L1570
_USERNAME_REGEX = re.compile(r"\A[\w-]{3,20}\Z")
_SUBREDDIT_NAME_REGEX = re.compile(r"\A(?!_)[A-Za-z0-9_]{3,21}\Z")


class CaseInsensitiveBooleanField(fields.Boolean):
    def _deserialize(
        self,
        value: Any,
        attr: Optional[str],
        data: Optional[Mapping[str, Any]],
        **kwargs: Any,
    ):
        if isinstance(value, str):
            value = value.lower().strip()
        return super()._deserialize(value, attr, data, **kwargs)  # type: ignore


def generic_boolean_field(required: bool = True):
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
        attr: Optional[str],
        data: Optional[Mapping[str, Any]],
        **kwargs: Any,
    ):
        if isinstance(value, str):
            if value.startswith("r/"):
                value = value[2:]
            elif value.startswith("u/"):
                value = "u_" + value[2:]
        return super()._deserialize(value, attr, data, **kwargs)  # type: ignore


def subreddit_field():
    return SubredditField(
        required=True,
        validate=validate.Regexp(
            _SUBREDDIT_NAME_REGEX, error="Subreddit name is invalid"
        ),
    )


def reddit_account_field(required: bool = True):
    return fields.String(
        required=required,
        validate=validate.Regexp(
            _USERNAME_REGEX, error="Reddit account name is invalid"
        ),
    )


def deletion_inverval_in_hours_field(
    field_class: Type[fields.Integer], required: bool = True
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


def simple_comment_field(required: bool = True):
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
    for key in data.keys():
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


def validate_scheduled_date(
    scheduled_date: datetime, field_name: str, validate_in_future: bool = True
):
    # Validate that the time is not in the past or within 2 minutes
    if validate_in_future and not is_in_future_with_minute_offset(scheduled_date, 2):
        raise MValidationError(
            "Posts must be scheduled more than 2 minutes in advance", field_name
        )

    # Validate that seconds are unused
    if scheduled_date.second != 0:
        raise MValidationError(
            "Posts cannot be scheduled with seconds granularity", field_name
        )

    # Validate the time is on a 5 minute boundary
    if scheduled_date.minute % 5 != 0:
        raise MValidationError(
            "Scheduled date must be on a 5 minute boundary", field_name
        )
