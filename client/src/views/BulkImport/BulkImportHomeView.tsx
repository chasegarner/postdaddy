import { useToast } from "@chakra-ui/react";
import React from "react";
import { ServerError } from "../../api/bulk";
import { CsvDropzone } from "../../components/CsvDropzone";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { PostStub } from "../../model/posts";

interface Props {
  onImportLoaded: (postData: PostStub[]) => void;
}

export function BulkImportHomeView(props: Props) {
  const toast = useToast();
  return (
    <CsvDropzone
      onUploadComplete={(postData) => props.onImportLoaded(postData)}
      onUploadFailure={(error: ServerError | string, filename: string) => {
        let title: string;
        let description: string;
        if (typeof error === "string") {
          title = error;
          description = "";
        } else if (error.type === "csv") {
          title = "Incorrect fields in CSV file";
          if (error.unknown.length > 0 && error.missing.length > 0) {
            description = `The uploaded CSV file "${filename}" is missing required columns (${makeGrammaticalList(
              error.missing
            )}) and contains invalid ones (${makeGrammaticalList(
              error.unknown
            )}).`;
          } else if (error.unknown.length > 0) {
            description = `The uploaded CSV file "${filename}" contains invalid columns (${makeGrammaticalList(
              error.unknown
            )}).`;
          } else {
            description = `The uploaded CSV file "${filename}" is missing required columns (${makeGrammaticalList(
              error.missing
            )}).`;
          }
        } else if (error.type === "badcsv") {
          title = "Invalid CSV file";
          description = `Uploaded file "${filename}" is not a valid CSV file.`;
        } else if (error.type === "bad-token") {
          title = "Problem with upload";
          description = "Uploaded data could not be verified.";
        } else {
          title = "Unknown error";
          description = "An unknown error occurred";
        }
        generateNotification(
          {
            title,
            description,
            type: NotificationType.Error,
            hasClose: true,
          },
          toast,
          false
        );
      }}
      onDeleteClick={() => console.log()}
    />
  );
}

function makeGrammaticalList(
  items: string[],
  conjunction: string = "and",
  quoteItems: boolean = true
) {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return quoteItems ? `"${items[0]}"` : items[0];
  }

  let result = "";

  for (const index in items) {
    if (Number.parseInt(index) == items.length - 1) {
      result += `${conjunction} ${quoteItems ? `"` : ""}${items[index]}${
        quoteItems ? `"` : ""
      }`;
    } else {
      result += `${quoteItems ? `"` : ""}${items[index]}${
        quoteItems ? `"` : ""
      }, `;
    }
  }

  return result;
}
