import React from "react";
import { getAllContent } from "../../api/content";
import { Uploader } from "../../components/uploader/Uploader";

export function MyContentView() {
  React.useEffect(() => {
    getAllContent();
  }, []);

  return (
    <>
      <Uploader />
    </>
  );
}
