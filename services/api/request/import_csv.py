from collections.abc import Callable, Mapping
import csv
import logging
from typing import Any, TypedDict, cast

from dateutil import parser as du_parser
from marshmallow import (
    EXCLUDE,
    Schema,
    ValidationError as MValidationError,
    fields,
    pre_load,
    validates_schema,
)

from api.date_query import resolve_date_from_query
from shared.error import PreconditionError, ValidationError
from shared.post_model import CsvCreatePostRequest, DeletionOptions
from shared.routing import RequestContext
from shared.util import get_iso_time_string

from . import normalize_csv, shared as shared_fields

logger = logging.getLogger(__name__)


class GetCsvImportResultsRequest(TypedDict, total=False):
    import_id: str
    localzone: str


class _AcceptCsvImportResultsRequestBase(TypedDict, total=False):
    localzone: str


class AcceptCsvImportResultsRequest(_AcceptCsvImportResultsRequestBase):
    import_id: str


class AuthorizeUploadRequest(TypedDict):
    checksum: str
    filename: str


class DeleteImportSessionRequest(TypedDict):
    import_id: str


class _OptionalCsvEntryFields(TypedDict, total=False):
    delete_after: int
    delete_if_below: int
    flair: str
    comment: str
    send_replies: bool
    nsfw: bool
    spoiler: bool
    oc: bool


class CsvEntry(_OptionalCsvEntryFields):
    title: str
    subreddit: str
    account: str
    text: str
    link: str
    file: str
    scheduled_date: str


class _DeleteRestorePendingPostRequest(TypedDict):
    import_id: str
    index: int


class _GetCsvImportResultsSchema(Schema):
    import_id = fields.String(required=False)
    localzone = fields.String(required=False)


class _AcceptCsvImportResultsSchema(Schema):
    import_id = fields.String(required=True)
    localzone = fields.String(required=False)


class _AuthorizeUploadRequest(Schema):
    checksum = fields.String(required=True)
    filename = fields.String(required=True)


class _DeleteOpenSessionSchema(Schema):
    import_id = fields.String(required=True)


class _DeleteRestorePendingPostSchema(Schema):
    import_id = fields.String(required=True)
    index = fields.Integer(required=True)


REQUIRED_COLUMNS = frozenset(["title", "subreddit", "account", "post_at"])


class DeleteAfterField(fields.Integer):
    def _deserialize(
        self,
        value: Any,
        attr: str | None,
        data: Mapping[str, Any] | None,
        **kwargs: Any,
    ):
        if not isinstance(value, str):
            raise MValidationError("Bad time interval")

        try:
            int_value = _convert_friendly_interval_to_hours(value)
        except ValueError:
            raise MValidationError(
                f'Unknown time interval {value}; must use suffix "h" for hours or "d" for days'
            )

        return super()._deserialize(int_value, attr, data, **kwargs)  # type: ignore


class PostAtField(fields.String):
    def _deserialize(
        self,
        value: Any,
        attr: str | None,
        data: Mapping[str, Any] | None,
        **kwargs: Any,
    ):
        if isinstance(value, str):
            cleaned_string = value.strip().lower()
            if cleaned_string.startswith("best_"):
                resolved_date = resolve_date_from_query(
                    cleaned_string.removeprefix("best_")
                )
                if not resolved_date:
                    raise MValidationError("Unrecognized best date format")
                return get_iso_time_string(resolved_date) + "_best"
        try:
            dt = du_parser.parse(value)
        except:
            raise MValidationError("Scheduled date not found or recognized")
        reduce_by_minutes = dt.minute % 5
        dt = dt.replace(minute=(dt.minute - reduce_by_minutes), second=0, microsecond=0)
        return get_iso_time_string(dt)


class _CsvEntrySchema(Schema):
    title = shared_fields.title_field()
    text = shared_fields.text_content_field()
    link = shared_fields.link_field()
    file = fields.String(required=False)
    subreddit = shared_fields.subreddit_field()
    account = shared_fields.reddit_account_field()
    comment = shared_fields.simple_comment_field(required=False)
    send_replies = shared_fields.generic_boolean_field(required=False)
    nsfw = shared_fields.generic_boolean_field(required=False)
    spoiler = shared_fields.generic_boolean_field(required=False)
    oc = shared_fields.generic_boolean_field(required=False)
    delete_after = shared_fields.deletion_inverval_in_hours_field(
        DeleteAfterField, required=False
    )
    delete_if_below = shared_fields.deletion_karma_threshold_field()
    scheduled_date = PostAtField(required=True)
    flair = fields.String(required=False)

    @pre_load
    def clean_data(
        self,
        data: dict[str, Any] | list[Any] | str | int | bool | None,
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, Mapping):
            raise MValidationError("Improper format")

        shared_fields.strip_strings_in_place(data)

        _delete_fields_if_empty_string(
            data,
            [
                "text",
                "link",
                "file",
                "comment",
                "delete_after",
                "delete_if_below",
                "flair",
            ],
        )

        if (
            data.get("link") is None
            and data.get("text") is None
            and data.get("file") is None
        ):
            data["text"] = ""

        return shared_fields.clean_data(data)

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate one of: text content, link, or file
        if data.get("text") and data.get("link") and data.get("file"):
            raise MValidationError(
                "Post may contain text content, a link, or a file, but not more than one",
                "link",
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


def validate_authorize_upload_request(context: RequestContext):
    try:
        return cast(
            AuthorizeUploadRequest,
            _AuthorizeUploadRequest().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_delete_open_session_request(context: RequestContext):
    try:
        return cast(
            DeleteImportSessionRequest,
            _DeleteOpenSessionSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_delete_restore_pending_post_request(context: RequestContext):
    try:
        return cast(
            _DeleteRestorePendingPostRequest,
            _DeleteRestorePendingPostSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_import_csv_data(csv_data: str):
    csv_data = _clean_csv_headers(csv_data)
    reader = csv.DictReader(csv_data.splitlines())
    truncated = False

    def truncate():
        nonlocal truncated
        truncated = True

    return list(_validate_import_csv_data(reader, truncate)), truncated


def _clean_csv_headers(csv_data: str):
    headers_string, sep, body = csv_data.strip().partition("\n")
    headers = headers_string.split(",")
    normalized_headers = normalize_csv.HeaderNormalizer(
        headers=headers,
        alias_list=[
            (["user"], "account"),
            (["replies"], "send_replies"),
            (["remove_at"], "delete_after"),
            (
                ["delete_threshold", "deletion_threshold", "remove_min_upvotes"],
                "delete_if_below",
            ),
            (["spoilers"], "spoiler"),
            (["original_content"], "oc"),
            (["content"], "text"),
        ],
        internal_transforms=[("post_at", "scheduled_date")],
    ).normalize()
    rejoined_headers = ",".join(normalized_headers)
    return f"{rejoined_headers}{sep}{body}"


def _validate_import_csv_data(
    reader: Any, on_truncate: Callable[[], None]
):  # csv.DictReader[str]
    schema = _CsvEntrySchema(unknown=EXCLUDE)
    for index, row in enumerate(reader):
        if index == 500:
            on_truncate()
            return
        logger.debug("Looking at row: %s", row)
        yield _validate_csv_row(index + 1, row, schema)


def _validate_csv_row(
    index: int, row: dict[str, str], schema: _CsvEntrySchema
) -> CsvCreatePostRequest:
    try:
        casted_row = cast(
            CsvEntry,
            schema.load(row),
        )
    except MValidationError as e:
        try:
            messages = e.messages_dict
        except TypeError:
            logger.exception("Expected messages to be a dict, got %s", e.messages)  # type: ignore
            raise PreconditionError("Errors should be in a dict format")
        valid_data = cast(Any, e.valid_data)
        # Apply the validated data, keeping raw fields only of bad data
        raw_row = cast(CsvEntry, {**row, **valid_data})
        return _build_stub(raw_row, index, messages)
    else:
        return _build_stub(casted_row, index)


def _build_stub(
    row: CsvEntry, index: int, errors: dict[str, list[str]] | None = None
) -> CsvCreatePostRequest:
    comment_body = row.get("comment")
    if row["scheduled_date"].endswith("_best"):
        row["scheduled_date"] = row["scheduled_date"].removesuffix("_best")
        use_best = True
    else:
        use_best = False
    request: CsvCreatePostRequest = {
        "deletion_options": None,
        "account": row["account"],
        "scheduled_date": row["scheduled_date"],
        "use_best_time": use_best,
        "content": {
            "title": row["title"],
            "text": row.get("text"),
            "link": row.get("link"),
            # These are not actually file IDs, but file names. Just a limitation of the current data model
            "file_id": row.get("file"),
            "subreddit": row["subreddit"],
            # TODO (PD-16): This value should have a global default in settings
            "send_replies_to_inbox": row.get("send_replies", False),
            "spoilers": row.get("spoiler", False),
            "nsfw": row.get("nsfw", False),
            # TODO: For some Subreddits, OC is required. This will need to be dynamically computed per subreddit?
            "original_content": row.get("oc", False),
            "comments": [{"body": comment_body}] if comment_body else [],
            "flair": row.get("flair"),
        },
        "csv_index": index,
        "errors": errors,
        "edited_after_upload": False,
        "marked_as_scheduled": False,
        "marked_as_deleted": False,
    }

    if (interval := row.get("delete_after")) is not None:
        deletion_options: DeletionOptions = {
            "interval_in_hours": interval,
            "karma_threshold": row.get("delete_if_below"),
        }
        request["deletion_options"] = deletion_options

    return request


def _convert_friendly_interval_to_hours(interval_str: str):
    cleaned_interval = interval_str.replace(" ", "").strip().lower()

    if cleaned_interval[-1].isdigit():
        return int(cleaned_interval)

    number = int(cleaned_interval[:-1])

    if cleaned_interval.endswith("h"):
        return number
    elif cleaned_interval.endswith("d"):
        return 24 * number

    raise ValueError


def _delete_fields_if_empty_string(data: dict[str, Any], csv_fields: list[str]):
    for field in csv_fields:
        if data.get(field) == "":
            del data[field]


# def _offset_date_for_timezone(date: datetime, timezone: str):
#     user_zone = pytz.timezone(timezone)
#     try:
#         localmoment = user_zone.localize(date, is_dst=None)
#         return localmoment.astimezone(pytz.utc)
#     except pytz.exceptions.NonExistentTimeError:
#         raise
