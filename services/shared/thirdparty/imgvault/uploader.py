from pathlib import Path
from typing import ReadOnly, TypedDict

from shared.thirdparty import uploader
from shared.thirdparty.imgvault.api import Imgvault, ImgvaultKey


class DeletionInfo(TypedDict):
    file_id: ReadOnly[str]


class ImgvaultUploader(uploader.Uploader[ImgvaultKey, DeletionInfo]):
    async def upload_image_async(
        self, authorization: ImgvaultKey, path: Path
    ) -> uploader.UploadInformation[DeletionInfo] | None:
        async with Imgvault() as iv:
            result = await iv.upload_media(authorization, path, keep_audio=False)

        if result is None:
            return None

        return uploader.UploadInformation(result.url, {"file_id": result.id})

    async def upload_video_async(
        self, authorization: ImgvaultKey, path: Path, *, disable_audio: bool
    ) -> uploader.UploadInformation[DeletionInfo] | None:
        async with Imgvault() as iv:
            result = await iv.upload_media(
                authorization, path, keep_audio=not disable_audio
            )

        if result is None:
            return None

        return uploader.UploadInformation(result.url, {"file_id": result.id})

    def delete_media(self, authorization: ImgvaultKey, info: DeletionInfo):
        with Imgvault() as iv:
            return iv.delete_media(authorization, info["file_id"])

    async def was_media_deleted_async(
        self, authorization: ImgvaultKey, link: str
    ) -> bool:
        async with Imgvault() as iv:
            id_ = link.rsplit("/", maxsplit=1)
            file_components = id_[-1].split(".")
            return await iv.was_media_deleted(authorization, file_components[0])
