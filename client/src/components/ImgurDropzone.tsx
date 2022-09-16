import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import request from "superagent";
import { ErrorCode } from "react-dropzone";

interface ImgurDropzoneProps {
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

export function ImgurDropzone(props: ImgurDropzoneProps) {
  const [uploading, setUploading] = React.useState<boolean>(false);
  const [deleteHash, setDeleteHash] = React.useState<string | undefined>(
    undefined
  );
  return (
    <Dropzone
      description="JPG, PNG, GIF, or TIFF up to 20MB"
      loading={uploading}
      maxSizeInMegabytes={20}
      acceptedMimeTypes={{
        "image/jpeg": [".jpg", ".jpeg"],
        "image/png": [".png"],
        "image/gif": [".gif"],
        "image/tiff": [".tif", ".tiff"],
      }}
      onFileDrop={async (file, clearData) => {
        setUploading(true);
        const data = new FormData();
        data.append("image", file);
        let response;
        try {
          response = await request
            .post("https://api.imgur.com/3/image")
            .set("Authorization", "Client-ID 4682dce69de7062")
            .send(data);
        } catch (e) {
          setUploading(false);
          props.onUploadFailure();
          clearData();
          return;
        }
        setUploading(false);
        setDeleteHash(response.body.data["deletehash"]);
        props.onUploadComplete(response.body.data["link"]);
      }}
      onClear={async () => {
        props.onDeleteClick();
        let response;
        try {
          response = await request
            .delete(`https://api.imgur.com/3/image/${deleteHash}`)
            .set("Authorization", "Client-ID 4682dce69de7062")
            .send();
        } catch (e) {
          console.error("Failed to delete the image from Imgur");
        }
        setDeleteHash(undefined);
      }}
      onFileRejected={(file, code) => {
        if (code === ErrorCode.FileTooLarge) {
          alert(`File "${file.name}" is too large to upload.`);
        } else if (code === ErrorCode.FileInvalidType) {
          alert(
            `File "${file.name}" cannot be uploaded. Only JPG, PNG, GIF, and TIFF files can be uploaded.`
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
