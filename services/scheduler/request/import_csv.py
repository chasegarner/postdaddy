import csv
from datetime import datetime
import logging
from typing import Any, Optional, TypedDict, Union, cast

from marshmallow import (
    fields,
    pre_load,
    Schema,
    ValidationError as MValidationError,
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


logger = logging.getLogger(__name__)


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
    oc: bool
    delete_after: int
    deletion_threshold: int
    post_at: datetime
    flair: str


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
    nsfw = shared_fields.generic_boolean_field(required=False)
    spoiler = shared_fields.generic_boolean_field(required=False)
    oc = shared_fields.generic_boolean_field(required=False)
    delete_after = shared_fields.deletion_inverval_in_hours_field(required=False)
    deletion_threshold = shared_fields.deletion_karma_threshold_field()
    post_at = fields.DateTime()  # TODO??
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


def validate_import_csv_data(csv_data: str):
    reader = csv.DictReader(csv_data.splitlines())
    return list(_validate_import_csv_data(reader))


def _validate_import_csv_data(reader: Any):  # csv.DictReader[str]):
    schema = _CsvEntrySchema()
    # TODO: Maybe add the row number here?
    for index, row in enumerate(reader):
        logger.warn(f"Looking at row: {row}")
        yield _validate_csv_row(index + 1, row, schema)


def _validate_csv_row(
    index: int, row: dict[str, str], schema: _CsvEntrySchema
) -> StandalonePostStub:
    try:
        casted_row = cast(
            CsvEntry,
            schema.load(row),
        )
    except MValidationError as e:
        messages = cast(Any, e.messages)  # type: ignore
        valid_data = cast(Any, e.valid_data)
        # Apply the validated data, keeping raw fields only of bad data
        raw_row = cast(CsvEntry, {**row, **valid_data})
        return _build_stub(raw_row, index, messages)
    else:
        return _build_stub(casted_row, index)


def _build_stub(
    row: CsvEntry, index: int, errors: Optional[Any] = None
) -> StandalonePostStub:
    content = StandalonePostContent(
        title=row["title"],
        content=row["content"],
        link=row["link"],
        subreddit=row["subreddit"],
        send_replies_to_inbox=row["send_replies"],
        spoilers=row["spoiler"],
        nsfw=row["nsfw"],
        original_content=row["oc"],
        flair=None,  # TODO
    )

    deletion_options = DeletionOptions(
        row["delete_after"], row["deletion_threshold"] if row["delete_after"] else None
    )

    parameters = PostableItemParameters(
        row["account"], get_iso_time_string(row["post_at"]), deletion_options
    )

    return StandalonePostStub(content, parameters, index, errors)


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
