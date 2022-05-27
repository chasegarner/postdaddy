import React from "react";
import { CsvDropzone } from "../../components/CsvDropzone";
import { BulkImportView } from "./BulkImportView";

export function BulkImportHomeView() {
  return (
    <BulkImportView>
      <CsvDropzone
        onUploadComplete={() => console.log("upload complete")}
        onUploadFailure={() => console.log()}
        onDeleteClick={() => console.log()}
      />
    </BulkImportView>
  );
}
