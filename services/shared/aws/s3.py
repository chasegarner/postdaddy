import logging
from typing import TYPE_CHECKING, Final, ReadOnly, TypedDict

import boto3
from botocore.client import Config

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client


logger: Final = logging.getLogger(__name__)


class PostFields(TypedDict):
    url: ReadOnly[str]
    fields: ReadOnly[dict[str, str]]


class S3Adapter:
    def __init__(self, bucket_name: str):
        self._s3: S3Client = boto3.client("s3")
        self._bucket_name = bucket_name
        region = self._s3.get_bucket_location(Bucket=self._bucket_name)[
            "LocationConstraint"
        ]
        region_str = "" if region is None else f"{region}."
        self._s3: S3Client = boto3.client(
            "s3",
            region_name=region,
            endpoint_url=f"https://s3.{region_str}amazonaws.com",
            config=Config(signature_version="s3v4"),
        )

    def read_file(self, file_path: str):
        if file_path.startswith("/"):
            file_path = file_path[1:]

        try:
            response = self._s3.get_object(Bucket=self._bucket_name, Key=file_path)
        except Exception:
            error_message = "Failed to load a file from S3"
            raise S3Error(error_message)

        try:
            data = response["Body"].read()
            response["Body"].close()
        except Exception:
            error_message = "Failed to read a file stream from S3"
            raise S3Error(error_message)
        else:
            return data


class S3Error(Exception):
    pass
