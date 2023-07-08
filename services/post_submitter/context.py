from dataclasses import dataclass

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.dynamo import DynamoAdapter
from shared.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.thirdparty.imgvault.api import ImgvaultKey
from shared.thirdparty.imgvault.authorizer import ImgvaultConnectionsAccessor
from shared.thirdparty.imgvault.uploader import (
    DeletionInfo,
    ImgvaultKey,
    ImgvaultUploader,
)
from shared.thirdparty.redgifs.authorizer import RedgifsConnectionsAccessor
from shared.thirdparty.redgifs.uploader import RedgifsUploader
from shared.uploads import UploadHandler


@dataclass(frozen=True)
class SubmissionContext:
    scheduler: PostScheduler
    filesystem: ContentFilesystem
    imgur_uploader: UploadHandler[None, str]
    analytics: AnalyticsManager
    subscription_manager: SubscriptionManager
    redgifs_connections_accessor: RedgifsConnectionsAccessor
    imgvault_connections_accessor: ImgvaultConnectionsAccessor
    _third_party_upload_tracker_table_adapter: DynamoAdapter

    def make_redgifs_uploader(self, access_token: str):
        return UploadHandler[str, str](
            authorization=access_token,
            inner_uploader=RedgifsUploader(),
            provider_name="redgifs",
            table_adapter=self._third_party_upload_tracker_table_adapter,
        )

    def make_imgvault_uploader(self, key: ImgvaultKey):
        return UploadHandler[ImgvaultKey, DeletionInfo](
            authorization=key,
            inner_uploader=ImgvaultUploader(),
            provider_name="imgvault",
            table_adapter=self._third_party_upload_tracker_table_adapter,
        )
