import csv
from typing import Any, Optional, TypedDict, Union, cast

from marshmallow import (
    fields,
    pre_load,
    Schema,
    ValidationError as MValidationError,
)

from . import shared as shared_fields
from shared.error import ValidationError
from shared.routing import RequestContext


class GetCsvImportResultsRequest(TypedDict, total=False):
    import_id: str


class AcceptCsvImportResultsRequest(TypedDict):
    import_id: str
    posts_to_accept: list[str]


class CheckForImportRequest(TypedDict):
    checksum: str


class CsvEntry(TypedDict):
    title: str
    content: Optional[str]
    link: Optional[str]
    subreddit: str
    account: str
    comment: Optional[str]
    send_replies: bool
    nsfw: bool
    spoiler: bool
    delete_after: int
    deletion_threshold: int
    post_at: str
    flair: str


class EntryError(TypedDict):
    messages: Any
    entry: CsvEntry


class _GetCsvImportResultsSchema(Schema):
    import_id = fields.String(required=False)


class _AcceptCsvImportResultsSchema(Schema):
    # TODO: fields.UUID converts to a UUID object, this isn't what I want
    import_id = fields.String(required=True)
    posts_to_accept = fields.List(fields.UUID(), required=True)


class _CheckForImportSchema(Schema):
    checksum = fields.String(required=True)


class _CsvEntrySchema(Schema):
    title = shared_fields.title_field()
    content = shared_fields.content_field()
    link = shared_fields.link_field()
    subreddit = shared_fields.subreddit_field()
    account = shared_fields.reddit_account_field()
    comment = shared_fields.post_comment_field()
    send_replies = shared_fields.generic_boolean_field()
    nsfw = shared_fields.generic_boolean_field()
    spoiler = shared_fields.generic_boolean_field()
    delete_after = shared_fields.deletion_inverval_in_hours_field(required=False)
    deletion_threshold = shared_fields.deletion_karma_threshold_field()
    post_at = fields.String()  # TODO
    flair = fields.String()  # TODO

    @pre_load
    def clean_data(
        self,
        data: Union[dict[str, Any], list[Any], str, int, bool, None],
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, dict):
            raise MValidationError("Improper format")
        if data.get("delete_after"):
            data["delete_after"] = _convert_friendly_interval_to_hours(
                str(data["delete_after"])
            )
        return data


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


def validate_check_if_import_exists(context: RequestContext):
    try:
        return cast(
            CheckForImportRequest,
            _CheckForImportSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_import_csv_data(csv_data: str) -> list[Union[CsvEntry, EntryError]]:
    reader = csv.DictReader(csv_data)
    return list(_validate_import_csv_data(reader))


def _validate_import_csv_data(reader: csv.DictReader[str]):
    schema = _CsvEntrySchema()
    # TODO: Maybe add the row number here?
    for row in reader:
        yield _validate_csv_row(row, schema)


def _validate_csv_row(
    row: dict[str, str], schema: _CsvEntrySchema
) -> Union[CsvEntry, EntryError]:
    try:
        return cast(
            CsvEntry,
            schema.load(row),
        )
    except MValidationError as e:
        return {"messages": e.messages, "entry": cast(CsvEntry, row)}  # type: ignore


def _convert_friendly_interval_to_hours(interval_str: str):
    cleaned_interval = interval_str.strip().lower()

    if cleaned_interval[-1].isdigit():
        return int(cleaned_interval)

    number = int(cleaned_interval[:-1])

    if cleaned_interval.endswith("h"):
        return number
    elif cleaned_interval.endswith("d"):
        return 24 * number

    raise ValueError
