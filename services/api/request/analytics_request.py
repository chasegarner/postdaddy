from datetime import datetime
from typing import TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields

from shared.error import ValidationError
from shared.routing import RequestContext


class _GetAllAnalyticsRequestBase(TypedDict, total=False):
    localzone: str
    accounts: list[str]
    subreddits: list[str]


class _GetAllAnalyticsRequest(_GetAllAnalyticsRequestBase):
    start_date: datetime
    end_date: datetime


class _GetAllAnalyticsSchema(Schema):
    localzone = fields.String(required=False)
    start_date = fields.DateTime(required=True)
    end_date = fields.DateTime(required=True)
    accounts = fields.List(fields.String(required=True), required=False)
    subreddits = fields.List(fields.String(required=True), required=False)


def validate_get_all_analytics_request(context: RequestContext):
    try:
        return cast(
            _GetAllAnalyticsRequest,
            _GetAllAnalyticsSchema().load(context.query_params),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore
