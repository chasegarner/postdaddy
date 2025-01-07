from datetime import datetime
from typing import NotRequired, ReadOnly, TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields

from api.request.shared import DelimitedListField
from shared.error import ValidationError
from shared.routing import RequestContext


class _GetAllAnalyticsRequest(TypedDict):
    start_date: ReadOnly[datetime]
    end_date: ReadOnly[datetime]
    localzone: ReadOnly[NotRequired[str]]
    accounts: ReadOnly[NotRequired[list[str]]]
    subreddits: ReadOnly[NotRequired[list[str]]]
    include_deleted: ReadOnly[NotRequired[bool]]


class _GetAllAnalyticsSchema(Schema):
    localzone = fields.String(required=False)
    start_date = fields.DateTime(required=True)
    end_date = fields.DateTime(required=True)
    accounts = DelimitedListField(fields.String(required=True), required=False)
    subreddits = DelimitedListField(fields.String(required=True), required=False)
    include_deleted = fields.Boolean(required=False)


def validate_get_all_analytics_request(context: RequestContext):
    try:
        return cast(
            _GetAllAnalyticsRequest,
            _GetAllAnalyticsSchema().load(context.query_params),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)
