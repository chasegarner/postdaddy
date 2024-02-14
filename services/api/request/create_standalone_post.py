from collections.abc import Mapping
from datetime import datetime
from typing import Any, cast

from marshmallow import (
    Schema,
    ValidationError as MValidationError,
    fields,
    post_load,
    pre_load,
    validates,
    validates_schema,
)

from shared.date import get_iso_time_string
from shared.error import ValidationError
from shared.reddit.post_model import (
    CreateRedditPostRequest,
    UpdatePendingRedditImportRequest,
)
from shared.routing import RequestContext

from . import shared as shared_fields


class _CreateRedditPostRequestContentSchema(Schema):
    title = shared_fields.title_field()
    text = shared_fields.text_content_field()
    link = shared_fields.link_field()
    file_id = fields.String(missing=lambda: None, allow_none=True)
    subreddit = shared_fields.subreddit_field()
    send_replies_to_inbox = shared_fields.generic_boolean_field()
    nsfw = shared_fields.generic_boolean_field()
    spoilers = shared_fields.generic_boolean_field()
    original_content = shared_fields.generic_boolean_field()
    comments = shared_fields.post_comments_field()
    flair = fields.String(allow_none=True, missing=lambda: None)

    @pre_load
    def clean_data(
        self,
        data: dict[str, Any] | list[Any] | str | int | bool | None,
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, Mapping):
            error_message = "Improper format"
            raise MValidationError(error_message)
        shared_fields.strip_strings_in_place(data)
        return shared_fields.clean_data(data)

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content, link, or file_id but not more than one
        ensure_one = [
            data.get("text") is not None,
            data.get("link") is not None,
            data.get("file_id") is not None,
        ]
        if ensure_one.count(True) > 1:
            error_message = "Post may contain text, a link, or a file reference, but not more that one"
            raise MValidationError(
                error_message,
                "link",
            )
        return data


class _DeletionOptionsSchema(Schema):
    interval_in_hours = shared_fields.deletion_inverval_in_hours_field(fields.Integer)
    karma_threshold = shared_fields.deletion_karma_threshold_field()


class _CreateRedditPostRequestSchema(Schema):
    account = shared_fields.reddit_account_field()
    scheduled_date = fields.DateTime(required=True)
    content = fields.Nested(_CreateRedditPostRequestContentSchema, required=True)
    deletion_options = fields.Nested(_DeletionOptionsSchema, required=False)
    bypass_warnings = shared_fields.generic_boolean_field(required=False)
    guardrails = shared_fields.generic_boolean_field(required=False)

    @validates("scheduled_date")
    def validate_scheduled_date(self, scheduled_date: datetime):
        shared_fields.validate_scheduled_date(scheduled_date, "scheduled_date")

    @post_load
    def convert_scheduled_date_to_string(
        self,
        data: dict[str, Any],
        *args: Any,
        **kwargs: Any,
    ):
        data["scheduled_date"] = get_iso_time_string(data["scheduled_date"])
        return data


class _UpdatePendingRedditPostRequestSchema(Schema):
    post = fields.Nested(_CreateRedditPostRequestSchema, required=True)
    import_id = fields.String(required=True)
    index = fields.Integer(required=True)


# @beartype
def validate_standalone_post_request(context: RequestContext):
    try:
        validated_body = cast(
            CreateRedditPostRequest,
            _CreateRedditPostRequestSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


def validate_update_pending_post_request(context: RequestContext):
    try:
        validated_body = cast(
            UpdatePendingRedditImportRequest,
            _UpdatePendingRedditPostRequestSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


class LoadError(ValueError):
    def __init__(self, errors: dict[str, Any] | list[str] | str):
        self.errors = errors
