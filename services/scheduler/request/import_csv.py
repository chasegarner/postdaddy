from typing import TypedDict, cast

from marshmallow import (
    fields,
    Schema,
    ValidationError as MValidationError,
)

from shared.error import ValidationError
from shared.routing import RequestContext


class GetCsvImportResultsRequest(TypedDict, total=False):
    import_id: str


class AcceptCsvImportResultsRequest(TypedDict):
    import_id: str
    posts_to_accept: list[str]


class _GetCsvImportResultsSchema(Schema):
    import_id = fields.UUID(required=False)


class _AcceptCsvImportResultsSchema(Schema):
    # TODO: fields.UUID converts to a UUID object, this isn't what I want
    import_id = fields.UUID(required=True)
    posts_to_accept = fields.List(fields.UUID(), required=True)


def validate_get_csv_import_results_request(context: RequestContext):
    try:
        return cast(
            GetCsvImportResultsRequest,
            _GetCsvImportResultsSchema().load(context.query_params),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_accept_csv_import_results_request(context: RequestContext):
    try:
        return cast(
            AcceptCsvImportResultsRequest,
            _AcceptCsvImportResultsSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore
