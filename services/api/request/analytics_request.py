from datetime import datetime
from typing import TypedDict, cast

from marshmallow import fields, Schema, ValidationError as MValidationError

from shared.error import ValidationError
from shared.routing import RequestContext


class _GetAllAnalyticsRequestBase(TypedDict, total=False):
    start_date: datetime
    end_date: datetime
    localzone: str
    accounts: list[str]
    subreddits: list[str]


class _GetAllAnalyticsRequest(_GetAllAnalyticsRequestBase):
    pass


class _GetAllAnalyticsSchema(Schema):
    localzone = fields.String(required=False)
    start_date = fields.DateTime(required=False)
    end_date = fields.DateTime(required=False)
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
