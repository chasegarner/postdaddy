from pathlib import Path

from shared.thirdparty.redgifs.api import Redgifs
from shared.thirdparty.uploader import Uploader, UploadInformation


class RedgifsUploader(Uploader[str]):
    def __init__(self, access_token: str):
        self._access_token = access_token

    async def upload_image_async(self, path: Path):
        async with Redgifs() as rg:
            result = await rg.upload_image(self._access_token, path)

        if result is None:
            return None

        return UploadInformation(result.url, result.id)

    async def upload_video_async(self, path: Path, disable_audio: bool):
        async with Redgifs() as rg:
            result = await rg.upload_video(self._access_token, path)

        if result is None:
            return None

        return UploadInformation(result.url, result.id)

    def delete_media(self, info: str) -> bool:
        with Redgifs() as rg:
            return rg.delete_media(self._access_token, info)

    async def was_media_deleted_async(self, link: str):
        _prefix, redgifs_id = link.rsplit("/", maxsplit=1)
        redgifs_id = redgifs_id.removesuffix(".jpg")
        async with Redgifs() as rg:
            result = await rg.check_if_gif_deleted(self._access_token, redgifs_id)

        if result is None:
            return False

        return result
