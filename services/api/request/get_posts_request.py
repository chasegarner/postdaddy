from collections.abc import Mapping
import contextlib
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Final, Literal, cast, get_args

from marshmallow import (
    Schema,
    ValidationError as MValidationError,
    fields,
    post_load,
    pre_load,
    validate,
    validates_schema,
)

from shared.date import compute_local_date_bounds, get_iso_time_string
from shared.error import InvalidInputError, ValidationError
from shared.post_model import LifecycleStatus
from shared.routing import RequestContext
from shared.types import SimpleDateRange

from . import shared as shared_fields

Status = Literal[
    LifecycleStatus.SCHEDULED,
    LifecycleStatus.COMPLETED,
    LifecycleStatus.ATTENTION,
    LifecycleStatus.DRAFT,
]
STATUSES: Final = get_args(Status)

Order = Literal["ascending", "descending"]
ORDERS: Final = get_args(Order)


@dataclass(frozen=True)
class NewGetPostsRequest:
    all: bool = False
    order: Order = "ascending"
    status: Status | None = None
    file_id: str | None = None
    accounts: list[str] = field(default_factory=list)
    subreddits: list[str] = field(default_factory=list)
    range: SimpleDateRange | None = None


@dataclass(frozen=True)
class SubsequentGetPostsRequest:
    cursor: str


GetPostsRequest = NewGetPostsRequest | SubsequentGetPostsRequest


class _GetPostsRequestSchema(Schema):
    cursor = fields.String(required=False)
    status = fields.String(required=False, validate=validate.OneOf(STATUSES))
    accounts = fields.List(fields.String(required=True), required=False)
    subreddits = fields.List(fields.String(required=True), required=False)
    file_id = fields.String(required=False)
    order = fields.String(required=False, validate=validate.OneOf(ORDERS))
    utc_offset = fields.Integer(
        required=False, validate=validate.Range(min=-12, max=14)
    )
    year = fields.Integer(required=False, validate=validate.Range(min=2022))
    month = fields.Integer(required=False, validate=validate.Range(min=1, max=12))
    day = fields.Integer(required=False, validate=validate.Range(min=1, max=31))
    start = fields.DateTime(required=False)
    end = fields.DateTime(required=False)
    all = shared_fields.generic_boolean_field(required=False)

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

        data = dict(data)
        _strip_strings(data)
        try:
            with contextlib.suppress(KeyError):
                data["accounts"] = _split_on_comma(data["accounts"])
            with contextlib.suppress(KeyError):
                data["subreddits"] = _split_on_comma(data["subreddits"])
        except AttributeError:
            error_message = "Invalid filter format"
            raise MValidationError(error_message)
        return data

    @post_load
    def make_date_strings(
        self,
        data: dict[str, Any],
        *args: Any,
        **kwargs: Any,
    ):
        if start := data.get("start"):
            start = cast(datetime, start)
            data["start"] = get_iso_time_string(start)
        if end := data.get("end"):
            end = cast(datetime, end)
            data["end"] = get_iso_time_string(end)
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content or link but not both
        if data.get("cursor") and len(data) != 1:
            error_message = "A request with a cursor cannot contain other information."
            raise MValidationError(error_message)
        if data.get("end") and not data.get("start"):
            error_message = "Must specify the start of a range."
            raise MValidationError(error_message)
        if data.get("start") and data.get("year"):
            error_message = "Cannot specify a range and use date selection."
            raise MValidationError(error_message)
        if data.get("month") and not data.get("year"):
            error_message = "Cannot specify a month without a year."
            raise MValidationError(error_message)
        if data.get("day") and not data.get("month"):
            error_message = "Cannot specify a day without a month and a year."
            raise MValidationError(error_message)
        return data


def _strip_strings(data: dict[str, Any]):
    # ruff: noqa: PLC0206
    for key in data:
        if isinstance(value := data[key], str):
            data[key] = value.strip()


def _split_on_comma(data: str):
    return data.split(",")


def validate_get_posts_request(context: RequestContext):
    # TODO (Immut): This is not type safe at all
    try:
        validated_body = cast(
            dict[str, Any], _GetPostsRequestSchema().load(context.query_params)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)

    if "cursor" in validated_body:
        return SubsequentGetPostsRequest(**validated_body)

    if "year" in validated_body:
        try:
            validated_body["range"] = _compute_range_from_date_bounds(validated_body)
        except ValueError:
            error_message = "Invalid date"
            raise InvalidInputError(error_message)

    if "start" in validated_body:
        validated_body["range"] = _make_range(validated_body)

    _remove_keys(validated_body, ["utc_offset", "year", "month", "day", "start", "end"])

    if "subreddits" in validated_body:
        validated_body["subreddits"] = [
            subreddit.lower() for subreddit in validated_body["subreddits"]
        ]

    return NewGetPostsRequest(**validated_body)


def _compute_range_from_date_bounds(
    validated_request: dict[str, Any]
) -> SimpleDateRange:
    utc_offset = validated_request.get("utc_offset")
    year = validated_request.get("utc_offset")

    if (
        utc_offset is None
        or not isinstance(utc_offset, int)
        or year is None
        or not isinstance(year, int)
    ):
        error_message = "Bad date format"
        raise InvalidInputError(error_message)

    min_date, max_date = compute_local_date_bounds(
        utc_offset,
        year,
        validated_request.get("month"),
        validated_request.get("day"),
    )
    return {"start": min_date, "end": max_date}


def _make_range(validated_request: dict[str, Any]) -> SimpleDateRange:
    if "end" in validated_request:
        return {"start": validated_request["start"], "end": validated_request["end"]}
    return {"start": validated_request["start"]}


def _remove_keys(collection: dict[str, Any], keys: list[str]):
    for key in keys:
        collection.pop(key, None)
