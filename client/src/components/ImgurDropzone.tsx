import React from "react";
import { Dropzone, DropzoneProps } from "./Dropzone";
import request from "superagent";

interface ImgurDropzoneProps
  extends Omit<DropzoneProps, "onFileDrop" | "loading"> {
  onUploadComplete: (link: string) => void;
  onUploadFailure: () => void;
}

export function ImgurDropzone(props: ImgurDropzoneProps) {
  const [uploading, setUploading] = React.useState<boolean>(false);
  return (
    <Dropzone
      loading={uploading}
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
        console.log(response.body);
        setUploading(false);
        props.onUploadComplete(response.body.data["link"]);
      }}
      {...props}
    ></Dropzone>
  );
}
