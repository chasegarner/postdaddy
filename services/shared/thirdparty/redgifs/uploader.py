from pathlib import Path

from shared.thirdparty.redgifs.api import Redgifs
from shared.thirdparty.uploader import Uploader, UploadInformation


class RedgifsUploader(Uploader[str, str]):
    async def upload_image_async(self, authorization: str, path: Path):
        async with Redgifs() as rg:
            result = await rg.upload_image(authorization, path)

        if result is None:
            return None

        return UploadInformation(result.url, result.id)

    async def upload_video_async(
        self, authorization: str, path: Path, *, disable_audio: bool
    ):
        async with Redgifs() as rg:
            result = await rg.upload_video(
                authorization, path, keep_audio=not disable_audio
            )

        if result is None:
            return None

        return UploadInformation(result.url, result.id)

    def delete_media(self, authorization: str, info: str) -> bool:
        with Redgifs() as rg:
            return rg.delete_media(authorization, info)

    async def was_media_deleted_async(self, authorization: str, link: str):
        _prefix, redgifs_id = link.rsplit("/", maxsplit=1)
        redgifs_id = redgifs_id.removesuffix(".jpg")
        async with Redgifs() as rg:
            result = await rg.check_if_gif_deleted(authorization, redgifs_id)

        if result is None:
            return False

        return result
