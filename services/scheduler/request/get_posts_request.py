import contextlib
from dataclasses import dataclass, field
from typing import Any, Literal, Optional, Union, cast, get_args

from marshmallow import (
    fields,
    pre_load,
    Schema,
    ValidationError as MValidationError,
    validate,
    validates_schema,
)

from shared.error import ValidationError
from shared.routing import RequestContext


Status = Literal["scheduled", "completed", "error"]
STATUSES = get_args(Status)

Order = Literal["ascending", "descending"]
ORDERS = get_args(Order)


@dataclass
class NewGetPostsRequest:
    year: Optional[int] = None
    month: Optional[int] = None
    day: Optional[int] = None
    order: Order = "ascending"
    status: Status = "scheduled"  # TODO: consistent and lower
    utc_offset: int = 0
    accounts: list[str] = field(default_factory=list)
    subreddits: list[str] = field(default_factory=list)

    def __post_init__(self):
        self.accounts = [account.lower() for account in self.accounts]
        self.subreddits = [subreddit.lower() for subreddit in self.subreddits]


@dataclass
class SubsequentGetPostsRequest:
    cursor: str


GetPostsRequest = Union[NewGetPostsRequest, SubsequentGetPostsRequest]


class _DateRangeSchema(Schema):
    start = fields.DateTime(required=True)
    end = fields.DateTime(required=False)


class _GetPostsRequestSchema(Schema):
    cursor = fields.String(required=False)
    status = fields.String(required=False, validate=validate.OneOf(STATUSES))
    accounts = fields.List(fields.String(required=True), required=False)
    subreddits = fields.List(fields.String(required=True), required=False)
    order = fields.String(required=False, validate=validate.OneOf(ORDERS))
    utc_offset = fields.Integer(
        required=False, validate=validate.Range(min=-12, max=14)
    )
    year = fields.Integer(required=False, validate=validate.Range(min=2022))
    month = fields.Integer(required=False, validate=validate.Range(min=1, max=12))
    day = fields.Integer(required=False, validate=validate.Range(min=1, max=31))
    range = fields.Nested(_DateRangeSchema, required=False)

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
        try:
            with contextlib.suppress(KeyError):
                data["accounts"] = _split_on_comma(data["accounts"])
            with contextlib.suppress(KeyError):
                data["subreddits"] = _split_on_comma(data["subreddits"])
        except AttributeError:
            raise MValidationError("Invalid filter format")
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content or link but not both
        if data.get("cursor"):
            if len(data) != 1:
                raise MValidationError(
                    "A request with a cursor cannot contain other information."
                )
        if data.get("range") and data.get("year"):
            raise MValidationError("Cannot specify a range and use date selection.")
        if data.get("month") and not data.get("year"):
            raise MValidationError("Cannot specify a month without a year.")
        if data.get("day") and not data.get("month"):
            raise MValidationError("Cannot specify a day without a month and a year.")
        return data


def _strip_strings(data: dict[str, Any]):
    for key in data.keys():
        if isinstance(value := data[key], str):
            data[key] = value.strip()


def _split_on_comma(data: str):
    return data.split(",")


def validate_get_posts_request(context: RequestContext):
    try:
        validated_body = cast(
            dict[str, Any], _GetPostsRequestSchema().load(context.query_params)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    if "cursor" in validated_body:
        return SubsequentGetPostsRequest(**validated_body)

    return NewGetPostsRequest(**validated_body)
