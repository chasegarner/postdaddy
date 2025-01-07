from typing import Literal, NotRequired, ReadOnly, TypedDict


class UcKeys(TypedDict):
    public_key: ReadOnly[str]
    secret_key: ReadOnly[str]
    signing_secret_key: ReadOnly[str]
    stage_shared_enc_key: ReadOnly[str]


class _UcWebhookPayloadHookV07(TypedDict):
    id: ReadOnly[int]
    project_id: ReadOnly[int]
    project_pub_key: ReadOnly[str]
    target: ReadOnly[str]
    event: ReadOnly[Literal["file.uploaded", "file.infected"]]
    is_active: ReadOnly[bool]
    version: ReadOnly[Literal["0.7"]]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]


class _UcWebhookPayloadMimeV07(TypedDict):
    mime: ReadOnly[str]
    type: ReadOnly[str]
    subtype: ReadOnly[str]


class _UcWebhookPayloadGeoLocationV07(TypedDict):
    latitude: ReadOnly[float]
    longitude: ReadOnly[float]


class _UcWebhookPayloadImageV07(TypedDict):
    color_mode: ReadOnly[str]
    format: ReadOnly[str]
    height: ReadOnly[int]
    width: ReadOnly[int]
    orientation: ReadOnly[int | None]
    dpi: ReadOnly[list[int] | None]
    geo_location: ReadOnly[_UcWebhookPayloadGeoLocationV07 | None]
    datetime_original: ReadOnly[str | None]
    sequence: ReadOnly[bool]


class _UcWebhookPayloadVideoInnerV07(TypedDict):
    height: ReadOnly[int]
    width: ReadOnly[int]
    frame_rate: ReadOnly[int]
    bitrate: ReadOnly[int]
    codec: ReadOnly[str]


class _UcWebhookPayloadAudioInnerV07(TypedDict):
    bitrate: ReadOnly[int]
    codec: ReadOnly[str]
    sample_rate: ReadOnly[int]
    channels: ReadOnly[int]


class _UcWebhookPayloadVideoV07(TypedDict):
    duration: ReadOnly[int]
    format: ReadOnly[str]
    bitrate: ReadOnly[int]
    audio: ReadOnly[list[_UcWebhookPayloadAudioInnerV07]]
    video: ReadOnly[list[_UcWebhookPayloadVideoInnerV07]]


class _UcWebhookPayloadContentInfoV07(TypedDict):
    mime: ReadOnly[_UcWebhookPayloadMimeV07]
    image: ReadOnly[NotRequired[_UcWebhookPayloadImageV07]]
    video: ReadOnly[NotRequired[_UcWebhookPayloadVideoV07]]


class _UcWebhookPayloadVirusScanDataV07(TypedDict):
    infected: ReadOnly[bool]


class _UcWebhookPayloadVirusScanV07(TypedDict):
    data: ReadOnly[_UcWebhookPayloadVirusScanDataV07]
    datetime_created: ReadOnly[str]
    datetime_updated: ReadOnly[str]
    version: ReadOnly[str]


class _UcWebhookPayloadAppdataV07(TypedDict, total=False):
    uc_clamav_virus_scan: ReadOnly[_UcWebhookPayloadVirusScanV07]


class _UcWebhookPayloadDataV07(TypedDict):
    content_info: ReadOnly[_UcWebhookPayloadContentInfoV07]
    uuid: ReadOnly[str]
    is_image: ReadOnly[bool]
    is_ready: ReadOnly[bool]
    metadata: ReadOnly[dict[str, str]]
    appdata: ReadOnly[_UcWebhookPayloadAppdataV07]
    mime_type: ReadOnly[str]
    original_filename: ReadOnly[str]
    original_file_url: ReadOnly[str]
    datetime_removed: ReadOnly[str | None]
    size: ReadOnly[int]
    datetime_stored: ReadOnly[str | None]
    url: ReadOnly[str]
    datetime_uploaded: ReadOnly[str]
    variations: ReadOnly[None]


class _UcWebhookInitiatorDetailV07(TypedDict):
    addon_name: ReadOnly[str | None]
    request_id: ReadOnly[str | None]
    source_file_uuid: ReadOnly[NotRequired[str]]


class _UcWebhookInitiatorV07(TypedDict):
    type: ReadOnly[Literal["addon", "api", "system"]]
    detail: ReadOnly[_UcWebhookInitiatorDetailV07]


class UcWebhookPayloadV07(TypedDict):
    initiator: ReadOnly[_UcWebhookInitiatorV07]
    hook: ReadOnly[_UcWebhookPayloadHookV07]
    data: ReadOnly[_UcWebhookPayloadDataV07]
    file: ReadOnly[str]
