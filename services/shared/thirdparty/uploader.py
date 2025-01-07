import abc
from dataclasses import dataclass
from pathlib import Path
from typing import Generic, TypeVar

AuthorizationInfo = TypeVar("AuthorizationInfo")
DeletionInfo = TypeVar("DeletionInfo")


@dataclass(frozen=True)
class UploadInformation(Generic[DeletionInfo]):
    link: str
    deletion_info: DeletionInfo | None


class Uploader(Generic[AuthorizationInfo, DeletionInfo], metaclass=abc.ABCMeta):
    # @abc.abstractmethod
    # def upload_image(self, path: Path) -> UploadInformation[DeletionInfo] | None:
    #     raise NotImplementedError

    @abc.abstractmethod
    async def upload_image_async(
        self, authorization: AuthorizationInfo, path: Path
    ) -> UploadInformation[DeletionInfo] | None:
        raise NotImplementedError

    # @abc.abstractmethod
    # def upload_video(self, path: Path, disable_audio: bool) -> UploadInformation[DeletionInfo] | None:
    #     raise NotImplementedError

    @abc.abstractmethod
    async def upload_video_async(
        self, authorization: AuthorizationInfo, path: Path, *, disable_audio: bool
    ) -> UploadInformation[DeletionInfo] | None:
        raise NotImplementedError

    @abc.abstractmethod
    def delete_media(
        self, authorization: AuthorizationInfo, info: DeletionInfo
    ) -> bool:
        raise NotImplementedError

    # @abc.abstractmethod
    # async def delete_media_async(self, info: DeletionInfo) -> bool:
    #     raise NotImplementedError

    # @abc.abstractmethod
    # def was_media_deleted(self, link: str) -> bool:
    #     raise NotImplementedError

    @abc.abstractmethod
    async def was_media_deleted_async(
        self, authorization: AuthorizationInfo, link: str
    ) -> bool:
        raise NotImplementedError
