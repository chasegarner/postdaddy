import React from "react";
import { getContentUploadUrlParameters } from "../../api/content";

export function MyContentView() {
  React.useEffect(() => {
    getContentUploadUrlParameters();
  }, []);

  return <></>;
}
