from enum import Enum
from typing import Any, TypedDict

from shared.dynamo import DynamoAdapter
from shared.principal import Principal


class _ContentType(str, Enum):
    IMAGE = "image"
    GIF = "gif"
    VIDEO = "video"


class _Resolution(TypedDict):
    x: int
    y: int


class _PostRecord(TypedDict):
    date: str
    post_id: str


class ContentRowKeys(TypedDict):
    pid: str
    sk: str
    sk2: str
    upload_date: str
    last_modified: str


class ProjectedContentRow(ContentRowKeys):
    filename: str
    uploaded_by: str
    type: _ContentType
    nsfw: bool
    transforms: str  # TODO
    size: int
    resolution: _Resolution
    last_posted: str
    tags: set[str]


class ContentRow(ProjectedContentRow):
    comment: str
    posted_to: dict[str, _PostRecord]
    scheduled_to: dict[str, _PostRecord]


class ContentManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._table_adapter = table_adapter

    def add_content(self, principal: Principal, content_id: str, content_metadata: Any):
        pass

    def delete_content(self, principal: Principal, content_id: str):
        # if pending_posts:
        #    raise Error
        pass

    def get_content_info(self, principal: Principal, identifier: str):
        pass

    def get_content_paginated(self):
        pass

    def get_pending_posts_for_content(self, principal: Principal, content_id: str):
        pass
