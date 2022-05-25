import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import request from "superagent";
import { ErrorCode } from "react-dropzone";

interface CsvDropzoneProps {
  onUploadComplete: (link: string) => void;
  onUploadFailure: () => void;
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

export function CsvDropzone(props: CsvDropzoneProps) {
  const [uploading, setUploading] = React.useState<boolean>(false);
  return (
    <Dropzone
      description="CSV file up to 2MB"
      loading={uploading}
      maxSizeInMegabytes={2}
      acceptedMimeTypes={["text/csv"]}
      onFileDrop={async (file, clearData) => {
        setUploading(true);
        const data = new FormData();
        data.append("file", file);
        let response;
        try {
          response = await request
            .post(`https://api.${SERVICE_URL}/v1/reddit/posts/import`)
            .send(data);
        } catch (e) {
          setUploading(false);
          props.onUploadFailure();
          clearData();
          return;
        }
        setUploading(false);
        props.onUploadComplete(response.body.data["link"]);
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
