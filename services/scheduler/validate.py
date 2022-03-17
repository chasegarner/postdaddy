import contextlib
from typing import Any

from marshmallow import (
    fields,
    post_load,
    pre_load,
    Schema,
    ValidationError,
    validates,
    validates_schema,
)


class CreateStandalonePostRequest(Schema):
    account = fields.Str(required=True)

    @pre_load
    def clean_data(self, data: dict[str, Any]):
        _strip_strings(data)
        with contextlib.suppress(KeyError):
            data["subreddit"] = _clean_subreddit_name(data["subreddit"])
        with contextlib.suppress(KeyError):
            data["account"] = _clean_account_name(data["account"])
        return data

    @validates_schema
    def validate_local_semantics(self, data: dict[str, Any]):
        # Validate content or link but not both
        if data.get("content") and data.get("link"):
            raise ValidationError(
                "Post may contain text content or a link, but not both", "link"
            )
        if not (data.get("content") and data.get("link")):
            raise ValidationError(
                "Post must contain text content or a link; neither specified", "content"
            )
        return data


def _strip_strings(data: dict[str, Any]):
    for key in data.keys():
        if isinstance(value := data[key], str):
            data[key] = value.strip()


def _clean_subreddit_name(name: str):
    try:
        name = name.replace("/r/", "")
        return name.replace("r/", "")
    except AttributeError:
        return name


def _clean_account_name(name: str):
    try:
        name = name.replace("/u/", "")
        return name.replace("u/", "")
    except AttributeError:
        return name


# payload = request["content"]
#     return StandalonePost(
#         app_id=authorized_user.app_id,
#         team_id=authorized_user.id,
#         contents=StandalonePostContent(
#             account=payload.get("account"),
#             title=payload.get("title"),
#             content=payload.get("content"),
#             link=payload.get("link"),
#             subreddit=payload.get("subreddit"),
#             send_replies_to_inbox=payload.get("send_replies_to_inbox"),
#             nsfw=payload.get("nsfw"),
#             spoilers=payload.get("spoilers"),
#             original_content=payload.get("original_content"),
#         ),
#         date_created=get_iso_time_string(),
#         created_by=authorized_user.id,
#         date_updated=get_iso_time_string(),
#         last_updated_by=authorized_user.id,
#         scheduled_date=request["scheduled_date"],
#     )
