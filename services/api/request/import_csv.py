import csv
from datetime import datetime
import logging
from typing import Any, Callable, Mapping, Optional, TypedDict, Union, cast

from marshmallow import (
    fields,
    EXCLUDE,
    pre_load,
    Schema,
    ValidationError as MValidationError,
    validates_schema,
)

from . import shared as shared_fields
from shared.error import PreconditionError, ValidationError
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
    content: str
    link: str
    delete_after: int
    deletion_threshold: int
    flair: str
    comment: str


class CsvEntry(_OptionalCsvEntryFields):
    title: str
    subreddit: str
    account: str
    send_replies: bool
    nsfw: bool
    spoiler: bool
    oc: bool
    scheduled_date: Union[str, datetime]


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


KNOWN_KEYS = frozenset(
    [
        "title",
        "content",
        "link",
        "subreddit",
        "account",
        "comment",
        "send_replies",
        "nsfw",
        "spoiler",
        "oc",
        "delete_after",
        "deletion_threshold",
        "post_at",
        "flair",
    ]
)


SPECIAL_DATE_VALUES = frozenset(
    ["best", "best_2nd", "best_3rd", "best_morning", "best_afternoon", "best_night"]
)


class PostAtField(fields.DateTime):
    def _deserialize(
        self,
        value: Any,
        attr: Optional[str],
        data: Optional[Mapping[str, Any]],
        **kwargs: Any,
    ):
        if isinstance(value, str):
            cleaned_string = value.strip().lower()
            if cleaned_string in SPECIAL_DATE_VALUES:
                return cleaned_string
        return super()._deserialize(value, attr, data, **kwargs)  # type: ignore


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
    deletion_threshold = shared_fields.deletion_karma_threshold_field(required=False)
    scheduled_date = PostAtField(required=True)
    flair = fields.String(required=False)  # TODO

    @pre_load
    def clean_data(
        self,
        data: Union[dict[str, Any], list[Any], str, int, bool, None],
        *args: Any,
        **kwargs: Any,
    ):
        if not isinstance(data, Mapping):
            raise MValidationError("Improper format")
        shared_fields.strip_strings_in_place(data)

        _delete_fields_if_empty_string(
            data,
            [
                "content",
                "link",
                "comment",
                "delete_after",
                "deletion_threshold",
                "flair",
            ],
        )

        data = shared_fields.clean_data(data)
        if data.get("delete_after"):
            data["delete_after"] = _convert_friendly_interval_to_hours(
                str(data["delete_after"])
            )

        # TODO: This is the only case where I rename the external name to match the internal one
        # I probably don't need to do this.
        data["scheduled_date"] = data["post_at"]
        del data["post_at"]

        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any], **kwargs: Any):
        # Validate content or link but not both
        if data.get("content") and data.get("link"):
            raise MValidationError(
                "Post may contain text content or a link, but not both", "link"
            )
        scheduled_date = data.get("scheduled_date")
        if isinstance(scheduled_date, datetime):
            # Because the timezone is fluid until the user opts to import posts, we don't want to validate
            # the post time against UTC here.
            shared_fields.validate_scheduled_date(
                scheduled_date, "scheduled_date", validate_in_future=False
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
    headers, sep, body = csv_data.partition("\n")
    headers = headers.split(",")
    return f"{','.join([header.lower().strip() for header in headers])}{sep}{body}"


def _validate_import_csv_data(
    reader: Any, on_truncate: Callable[[], None]
):  # csv.DictReader[str]
    schema = _CsvEntrySchema(unknown=EXCLUDE)
    # TODO: Need to check for bad fields here
    # TODO: Maybe add the row number here?
    for index, row in enumerate(reader):
        if index == 0:
            _validate_csv_fields(row)
        if index == 9_999:
            on_truncate()
            return
        logger.debug(f"Looking at row: {row}")
        yield _validate_csv_row(index + 1, row, schema)


def _validate_csv_fields(entry: Mapping[str, Any]):
    input_file_keys = set(entry.keys())
    unknown_keys = input_file_keys.difference(KNOWN_KEYS)
    unknown_keys.discard(None)  # type: ignore
    missing_keys = KNOWN_KEYS.difference(input_file_keys)

    if missing_keys == KNOWN_KEYS:
        raise NotACsvFile

    if missing_keys or unknown_keys:
        raise InvalidCsvHeaderError(
            missing_keys, unknown_keys, missing_keys == KNOWN_KEYS
        )


def _validate_csv_row(
    index: int, row: dict[str, str], schema: _CsvEntrySchema
) -> StandalonePostStub:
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
    row: CsvEntry, index: int, errors: Optional[dict[str, list[str]]] = None
) -> StandalonePostStub:
    content = StandalonePostContent(
        title=row["title"],
        content=row.get("content"),
        link=row.get("link"),
        subreddit=row["subreddit"],
        send_replies_to_inbox=row["send_replies"],
        spoilers=row["spoiler"],
        nsfw=row["nsfw"],
        original_content=row["oc"],
        comment=row.get("comment"),
        flair=None,  # TODO
    )

    if interval := row.get("delete_after"):
        deletion_options = DeletionOptions(interval, row.get("deletion_threshold"))
    else:
        deletion_options = None

    parameters = PostableItemParameters(
        row["account"],
        get_iso_time_string(row["scheduled_date"])
        if isinstance(row["scheduled_date"], datetime)
        else row["scheduled_date"],
        deletion_options,
    )

    return StandalonePostStub(
        content=content,
        post_parameters=parameters,
        csv_index=index,
        errors=errors,
        edited_after_upload=False,
    )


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


def _delete_fields_if_empty_string(data: dict[str, Any], fields: list[str]):
    for field in fields:
        if data.get(field) == "":
            del data[field]


# def _offset_date_for_timezone(date: datetime, timezone: str):
#     user_zone = pytz.timezone(timezone)
#     try:
#         localmoment = user_zone.localize(date, is_dst=None)
#         return localmoment.astimezone(pytz.utc)
#     except pytz.exceptions.NonExistentTimeError:
#         raise


class InvalidCsvHeaderError(Exception):
    def __init__(
        self,
        missing_keys: Union[set[str], frozenset[str]],
        unknown_keys: Union[set[str], frozenset[str]],
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(*args, **kwargs)
        self.missing_keys = sorted(list(missing_keys))
        self.unknown_keys = sorted(list(unknown_keys))


class NotACsvFile(Exception):
    pass
