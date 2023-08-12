import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import { ErrorCode } from "react-dropzone";
import { Stack, Text, useToast } from "@chakra-ui/react";
import { md5 } from "hash-wasm";
import {
  getUploadAuthorizationToken,
  ServerError,
  uploadAndImportPosts,
} from "../api/bulk";

interface CsvDropzoneProps {
  onUploadComplete: (sessionId: string, truncated: boolean) => void;
  onUploadFailure: (error: ServerError | string, filename: string) => void;
  onDeleteClick: () => void;
  dropzoneProps?: Partial<
    Omit<
      DropzoneProps,
      | "onClear"
      | "onFileDrop"
      | "maxSizeInMegabytes"
      | "acceptedMimeTypes"
      | "loading"
      | "onFileRejected"
    >
  >;
}

enum FileUploadedStatus {
  NeverUploaded,
  Uploaded,
  UploadedAndCompleted,
}

interface FileUploadInfo {
  status: FileUploadedStatus;
  checksum: string;
  token?: string;
}

interface UploadInfo {
  percent: string | undefined;
  fileSize: number | undefined;
  bytesUploaded: number;
}

export function CsvDropzone(props: CsvDropzoneProps) {
  const [uploading, setUploading] = React.useState<boolean>(false);
  const [progress, setProgress] = React.useState<UploadInfo | undefined>(
    undefined,
  );

  const toast = useToast();

  return (
    <Dropzone
      description="CSV file, 500 rows max"
      loading={uploading}
      loadingChildren={
        <Stack spacing={1} align={"center"}>
          <Text fontSize={"sm"} fontWeight={"medium"}>
            {progress ? `Uploading: ${progress.percent}%` : "Loading..."}
          </Text>
          {progress && (
            <Text fontSize="xs" color="muted">
              {progress?.bytesUploaded.toLocaleString()} /{" "}
              {progress?.fileSize?.toLocaleString()} bytes
            </Text>
          )}
        </Stack>
      }
      maxSizeInMegabytes={1}
      acceptedMimeTypes={{ "text/csv": [".csv"] }}
      onFileDrop={async (file, clearData) => {
        const contents = (await file.text()).trim();

        const localChecksum = await getFileChecksum(contents);

        setUploading(true);
        const [getTokenSuccess, tokenResponse] =
          await getUploadAuthorizationToken(file.name, localChecksum);

        if (!getTokenSuccess) {
          setUploading(false);
          clearData();
          props.onUploadFailure(tokenResponse, file.name);
          return;
        }

        const [uploadSuccess, uploadResponse] = await uploadAndImportPosts(
          contents,
          tokenResponse.token,
          (percent, loaded, total) =>
            setProgress({
              percent: percent?.toFixed(0) ?? undefined,
              fileSize: total,
              bytesUploaded: loaded,
            }),
        );

        if (!uploadSuccess) {
          setUploading(false);
          props.onUploadFailure(uploadResponse, file.name);
          clearData();
          setProgress(undefined);
          return;
        }

        props.onUploadComplete(
          uploadResponse.import_id,
          uploadResponse.truncated,
        );
        setUploading(false);
      }}
      onClear={async () => {
        props.onDeleteClick();
      }}
      onFileRejected={(file, code) => {
        if (code === ErrorCode.FileTooLarge) {
          alert(`File "${file.name}" is too large to upload.`);
        } else if (code === ErrorCode.FileInvalidType) {
          alert(
            `File "${file.name}" cannot be uploaded. Only CSV files can be uploaded.`,
          );
        } else if (code === ErrorCode.TooManyFiles) {
          alert("Only one file may be uploaded at at time.");
        } else if (code === ErrorCode.FileTooSmall) {
          alert(`File "${file.name}" is too small to upload.`);
        }
      }}
      {...props.dropzoneProps}
    ></Dropzone>
  );
}

async function getFileChecksum(fileData: string) {
  const normalizedLineEndings: string = fileData.includes("\r\n")
    ? fileData
    : fileData.replace(/\n/g, "\r\n");
  const data = new TextEncoder().encode(normalizedLineEndings);
  return await md5(data);
}

function convertBufferToHexString(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
