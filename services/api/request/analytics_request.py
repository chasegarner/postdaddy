from datetime import datetime
from typing import NotRequired, TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields

from api.request.shared import DelimitedListField
from shared.error import ValidationError
from shared.routing import RequestContext


class _GetAllAnalyticsRequest(TypedDict):
    start_date: datetime
    end_date: datetime
    localzone: NotRequired[str]
    accounts: NotRequired[list[str]]
    subreddits: NotRequired[list[str]]
    include_deleted: NotRequired[bool]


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
        raise ValidationError(e.messages)  # type: ignore
