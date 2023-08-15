import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import { ErrorCode } from "react-dropzone";
import { Stack, Text } from "@chakra-ui/react";
import { md5 } from "hash-wasm";
import {
  getUploadAuthorizationToken,
  ServerError,
  uploadAndImportPosts,
} from "../api/bulk";
import { useActionModal } from "./ActionDialog";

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

  const { showAlert } = useActionModal();

  return (
    <Dropzone
      acceptedMimeTypes={{ "text/csv": [".csv"] }}
      description="CSV file, 500 rows max"
      loading={uploading}
      loadingChildren={
        <Stack align="center" spacing={1}>
          <Text fontSize="sm" fontWeight="medium">
            {progress ? `Uploading: ${progress.percent}%` : "Loading..."}
          </Text>
          {progress && (
            <Text color="muted" fontSize="xs">
              {progress?.bytesUploaded.toLocaleString()} /{" "}
              {progress?.fileSize?.toLocaleString()} bytes
            </Text>
          )}
        </Stack>
      }
      maxSizeInMegabytes={1}
      onClear={() => {
        props.onDeleteClick();
      }}
      onFileDrop={async (file, clearData) => {
        const rawContents = await file.text();
        const contents = rawContents.trim();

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
      onFileRejected={(file, code) => {
        if (code === ErrorCode.FileTooLarge) {
          showAlert("Error", `File "${file.name}" is too large to upload.`);
        } else if (code === ErrorCode.FileInvalidType) {
          showAlert(
            "Error",
            `File "${file.name}" cannot be uploaded. Only CSV files can be uploaded.`,
          );
        } else if (code === ErrorCode.TooManyFiles) {
          showAlert("Error", "Only one file may be uploaded at at time.");
        } else if (code === ErrorCode.FileTooSmall) {
          showAlert("Error", `File "${file.name}" is too small to upload.`);
        }
      }}
      {...props.dropzoneProps}
    />
  );
}

async function getFileChecksum(fileData: string) {
  const normalizedLineEndings: string = fileData.includes("\r\n")
    ? fileData
    : fileData.replaceAll("\n", "\r\n");
  const data = new TextEncoder().encode(normalizedLineEndings);
  return await md5(data);
}

function convertBufferToHexString(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
