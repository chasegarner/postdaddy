from datetime import datetime
from typing import Any, Mapping, TypedDict, Union, cast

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
from shared.model import (
    DeletionOptions,
    PostableItemParameters,
    StandalonePostContent,
    StandalonePostStub,
)
from shared.routing import RequestContext
from shared.util import get_iso_time_string


class _InternalContentMixin(TypedDict, total=False):
    content: str
    link: str
    file_id: str
    comment: str
    flair: str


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
    ignore_warnings: bool


class CreatePostRequest(_CreatePostRequestOptional):
    account: str
    scheduled_date: datetime
    contents: _CreatePostRequestPayload


class UpdatePendingImportRequest(TypedDict):
    post: CreatePostRequest
    import_id: str
    index: int


class InnerStandalonePostRequestSchema(Schema):
    title = shared_fields.title_field()
    content = shared_fields.content_field()
    link = shared_fields.link_field()
    file_id = fields.String(required=False, allow_none=True)
    subreddit = shared_fields.subreddit_field()
    send_replies_to_inbox = shared_fields.generic_boolean_field()
    nsfw = shared_fields.generic_boolean_field()
    spoilers = shared_fields.generic_boolean_field()
    original_content = shared_fields.generic_boolean_field()
    comment = shared_fields.post_comment_field()
    # TODO: Flesh this out more
    flair = fields.String(required=False, allow_none=True)

    @pre_load
    def clean_data(
        self,
        data: Union[dict[str, Any], list[Any], str, int, bool, None],
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, Mapping):
            raise MValidationError("Improper format")
        shared_fields.strip_strings_in_place(data)
        data = shared_fields.clean_data(data)
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content, link, or file_id but not more than one
        ensure_one = [
            data.get("content") is not None,
            data.get("link") is not None,
            data.get("file_id") is not None,
        ]
        if ensure_one.count(True) != 1:
            raise MValidationError(
                "Post may contain text content, a link, or a file reference, but not more that one",
                "link",
            )
        return data


class _DeletionOptionsSchema(Schema):
    interval_in_hours = shared_fields.deletion_inverval_in_hours_field()
    karma_threshold = shared_fields.deletion_karma_threshold_field()


class _CreateStandalonePostRequestSchema(Schema):
    account = shared_fields.reddit_account_field()
    scheduled_date = fields.DateTime(required=True)
    contents = fields.Nested(InnerStandalonePostRequestSchema, required=True)
    deletion_options = fields.Nested(_DeletionOptionsSchema, required=False)
    ignore_warnings = shared_fields.generic_boolean_field(required=False)

    @validates("scheduled_date")
    def validate_scheduled_date(self, scheduled_date: datetime):
        shared_fields.validate_scheduled_date(scheduled_date, "scheduled_date")


class _UpdatePendingPostRequest(Schema):
    post = fields.Nested(_CreateStandalonePostRequestSchema, required=True)
    import_id = fields.String(required=True)
    index = fields.Integer(required=True)


# @beartype
def validate_standalone_post_request(context: RequestContext):
    try:
        validated_body = cast(
            CreatePostRequest, _CreateStandalonePostRequestSchema().load(context.body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


def validate_update_pending_post_request(context: RequestContext):
    try:
        validated_body = cast(
            UpdatePendingImportRequest, _UpdatePendingPostRequest().load(context.body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


def create_standalone_post_from_request(the_post: CreatePostRequest):
    post_content = the_post["contents"]

    content = StandalonePostContent(
        title=post_content["title"],
        content=post_content.get("content"),
        link=post_content.get("link"),
        file_id=post_content.get("file_id"),
        subreddit=post_content["subreddit"],
        send_replies_to_inbox=post_content["send_replies_to_inbox"],
        spoilers=post_content["spoilers"],
        nsfw=post_content["nsfw"],
        original_content=post_content["original_content"],
        flair=None,
        comment=post_content.get("comment"),
    )

    options = the_post.get("deletion_options")
    deletion_options = (
        None
        if options is None
        else DeletionOptions(
            options["interval_in_hours"], options.get("karma_threshold")
        )
    )

    parameters = PostableItemParameters(
        the_post["account"],
        get_iso_time_string(the_post["scheduled_date"]),
        deletion_options,
    )

    return StandalonePostStub(content=content, post_parameters=parameters)


def create_standalone_post_from_pending_import_request(
    update_request: CreatePostRequest, original_stub: StandalonePostStub
):
    updated_post = create_standalone_post_from_request(update_request)
    updated_post.errors = None
    updated_post.csv_index = original_stub.csv_index
    updated_post.edited_after_upload = True
    updated_post.id = original_stub.id
    return updated_post


class LoadError(ValueError):
    def __init__(self, errors: Union[dict[str, Any], list[str], str]):
        self.errors = errors
