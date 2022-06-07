import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import { ErrorCode } from "react-dropzone";
import { runGetRequest, runPostRequest, runPutRequest } from "../utils";
import { PostStub } from "../model/posts";
import { useToast } from "@chakra-ui/react";
import { ServerError } from "../model/error";

interface CsvDropzoneProps {
  onUploadComplete: (postData: PostStub[]) => void;
  onUploadFailure: (error: ServerError, filename: string) => void;
  onDeleteClick: () => void;
  dropzoneProps?: Omit<
    DropzoneProps,
    | "onClear"
    | "onFileDrop"
    | "maxSizeInMegabytes"
    | "acceptedMimeTypes"
    | "loading"
    | "onFileRejected"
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
}

export function CsvDropzone(props: CsvDropzoneProps) {
  const [uploading, setUploading] = React.useState<boolean>(false);

  const toast = useToast();

  async function uploadPosts(file: string) {
    const data = new FormData();
    data.append("file", file);
    const response = await runPostRequest(
      `https://api.${SERVICE_URL}/v1/reddit/posts/import`,
      data,
      { localzone: Intl.DateTimeFormat().resolvedOptions().timeZone }
    );

    return response;
  }

  return (
    <Dropzone
      description="CSV file up to 2MB"
      loading={uploading}
      maxSizeInMegabytes={2}
      acceptedMimeTypes={["text/csv"]}
      onFileDrop={async (file, clearData) => {
        const contents = (await file.text()).trim();

        const local_checksum = await getFileChecksum(contents);
        console.log(local_checksum);

        setUploading(true);

        const status = await checkIfPostsAlreadyUploaded(local_checksum);
        let checksum = status.checksum;

        console.log(checksum);

        if (status.status === FileUploadedStatus.NeverUploaded) {
          const response = await uploadPosts(contents);

          if (response.status !== 200) {
            setUploading(false);
            props.onUploadFailure(response.body["error"], file.name);
            clearData();
            return;
          }

          checksum = response.body["import_id"];
        }

        const posts: any[] = await getPendingPosts(checksum);

        // ONFAIL:
        //   setUploading(false);
        //   props.onUploadFailure();
        //   clearData();
        //   return;

        setUploading(false);
        props.onUploadComplete(posts);

        // clearData();
      }}
      onClear={async () => {
        props.onDeleteClick();
      }}
      onFileRejected={(file, code) => {
        if (code === ErrorCode.FileTooLarge) {
          alert(`File "${file.name}" is too large to upload.`);
        } else if (code === ErrorCode.FileInvalidType) {
          alert(
            `File "${file.name}" cannot be uploaded. Only CSV files can be uploaded.`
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

async function checkIfPostsAlreadyUploaded(
  checksum: string
): Promise<FileUploadInfo> {
  const existenceResponse = await runPutRequest(
    `https://api.${SERVICE_URL}/v1/reddit/posts/import`,
    { checksum }
  );

  if (existenceResponse.status === 404) {
    return {
      status: FileUploadedStatus.NeverUploaded,
      checksum,
    };
  } else if (existenceResponse.status === 200) {
    if (existenceResponse.body["completed_date"]) {
      return {
        status: FileUploadedStatus.UploadedAndCompleted,
        checksum,
      };
      // Warn user that file was previously uploaded and at least some posts were accepted
      // If good, skip to load posts
    } else {
      // Skip to load posts
      return {
        status: FileUploadedStatus.Uploaded,
        checksum,
      };
    }
  } else {
    throw Error("File upload check failed");
  }
}

async function getFileChecksum(fileData: string) {
  // const fileData = await file.arrayBuffer();
  const data = new TextEncoder().encode(fileData);
  const checksumBytes = await crypto.subtle.digest("SHA-256", data);
  return convertBufferToHexString(checksumBytes);
}

function convertBufferToHexString(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getPendingPosts(importId: string) {
  const response = await runGetRequest(
    `https://api.${SERVICE_URL}/v1/reddit/posts/import`,
    { import_id: importId }
  );
  return response.body;
}
