from typing import Literal, Optional, TypedDict


class UcKeys(TypedDict):
    public_key: str
    secret_key: str
    signing_secret_key: str


class _UcWebhookPayloadHookV07(TypedDict):
    id: int
    project_id: int
    project_pub_key: str
    target: str
    event: Literal["file.uploaded", "file.infected"]
    is_active: bool
    version: Literal["0.7"]
    created_at: str
    updated_at: str


class _UcWebhookPayloadMimeV07(TypedDict):
    mime: str
    type: str
    subtype: str


class _UcWebhookPayloadGeoLocationV07(TypedDict):
    latitude: float
    longitude: float


class _UcWebhookPayloadImageV07(TypedDict):
    color_mode: str
    format: str
    height: int
    width: int
    orientation: Optional[int]
    dpi: Optional[list[int]]
    geo_location: Optional[_UcWebhookPayloadGeoLocationV07]
    datetime_original: Optional[str]
    sequence: bool


class _UcWebhookPayloadVideoInnerV07(TypedDict):
    height: int
    width: int
    frame_rate: int
    bitrate: int
    codec: str


class _UcWebhookPayloadAudioInnerV07(TypedDict):
    bitrate: int
    codec: str
    sample_rate: int
    channels: int


class _UcWebhookPayloadVideoV07(TypedDict):
    duration: int
    format: str
    bitrate: int
    audio: list[_UcWebhookPayloadAudioInnerV07]
    video: list[_UcWebhookPayloadVideoInnerV07]


class _UcWebhookPayloadContentInfoV07Optional(TypedDict, total=False):
    image: _UcWebhookPayloadImageV07
    video: _UcWebhookPayloadVideoV07


class _UcWebhookPayloadContentInfoV07(_UcWebhookPayloadContentInfoV07Optional):
    mime: _UcWebhookPayloadMimeV07


class _UcWebhookPayloadVirusScanDataV07(TypedDict):
    infected: bool


class _UcWebhookPayloadVirusScanV07(TypedDict):
    data: _UcWebhookPayloadVirusScanDataV07
    datetime_created: str
    datetime_updated: str
    version: str


class _UcWebhookPayloadAppdataV07(TypedDict, total=False):
    uc_clamav_virus_scan: _UcWebhookPayloadVirusScanV07


class _UcWebhookPayloadDataV07(TypedDict):
    content_info: _UcWebhookPayloadContentInfoV07
    uuid: str
    is_image: bool
    is_ready: bool
    metadata: dict[str, str]
    appdata: _UcWebhookPayloadAppdataV07
    mime_type: str
    original_filename: str
    original_file_url: str
    datetime_removed: Optional[str]
    size: int
    datetime_stored: Optional[str]
    url: str
    datetime_uploaded: str
    variations: None


class UcWebhookPayloadV07(TypedDict):
    hook: _UcWebhookPayloadHookV07
    data: _UcWebhookPayloadDataV07
    file: str
