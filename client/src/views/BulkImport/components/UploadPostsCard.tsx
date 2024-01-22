import { HStack, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { DuplicateColumnsError, ServerError } from "../../../api/bulk";
import { Card } from "../../../components/Card";
import { CsvDropzone } from "../../../components/CsvDropzone";
import {
  showNotification,
  NotificationType,
} from "../../../context/NotificationContext";
import { Paths } from "../../../routes";
import { makeGrammaticalList } from "../../../utilities/string";
import { useIsDesktop } from "../../../hooks/desktop";
import { InstructionsList } from "./InstructionsList";
import { TemplateDownloadButton } from "./TemplateDownloadButton";

export function UploadPostsCard() {
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();
  const toast = useToast();

  const instructions = (
    <>
      <HStack justify="space-between">
        <Text fontSize="xl" fontWeight="medium">
          How to Use
        </Text>
        <TemplateDownloadButton />
      </HStack>
      <InstructionsList />
    </>
  );
  return (
    <Card height="100%">
      <Stack spacing={6}>
        {isDesktop && instructions}
        <CsvDropzone
          dropzoneProps={{ centerProps: { height: "100%" } }}
          onDeleteClick={() => {}}
          onUploadComplete={(sessionId, truncated) => {
            if (truncated) {
              showNotification(
                {
                  title: "Import File Truncated",
                  description:
                    "PostDaddy supports a maximum of 500 posts per import. Upload the rest as seperate files.",
                  type: NotificationType.Warning,
                  hasClose: true,
                },
                toast,
                {
                  autoclose: false,
                },
              );
            }
            navigate(`${Paths.ImportPostsConfirm}?session=${sessionId}`);
          }}
          onUploadFailure={(error: ServerError | string, filename: string) => {
            const readableError = makeFriendlyCsvError(error, filename);
            showNotification(
              {
                title: readableError.title,
                description: readableError.description,
                type: NotificationType.Error,
                hasClose: true,
              },
              toast,
              {
                autoclose: false,
              },
            );
          }}
        />
      </Stack>
    </Card>
  );
}

function makeFriendlyCsvError(error: ServerError | string, filename: string) {
  let title: string;
  let description: string;
  if (typeof error === "string") {
    title = error;
    description = "";
  } else if (error.type === "csv") {
    title = "Incorrect columns in CSV file";
    if (error.error.unknown.length > 0 && error.error.missing.length > 0) {
      description = `The uploaded CSV file "${filename}" is missing required columns (${makeGrammaticalList(
        error.error.missing,
      )}) and contains invalid ones (${makeGrammaticalList(
        error.error.unknown,
      )}).`;
    } else if (error.error.unknown.length > 0) {
      description = `The uploaded CSV file "${filename}" contains invalid columns (${makeGrammaticalList(
        error.error.unknown,
      )}).`;
    } else {
      description = `The uploaded CSV file "${filename}" is missing required columns (${makeGrammaticalList(
        error.error.missing,
      )}).`;
    }
  } else if (error.type === "badcsv") {
    title = "Invalid CSV file";
    description = `Uploaded file "${filename}" is not a valid CSV file.`;
  } else if (error.type === "bad-token") {
    title = "Problem with upload";
    description = "Uploaded data could not be verified.";
  } else if (error.type === "conflict") {
    title = "Conflicting column headers";
    description = `The uploaded CSV file "${filename}" contains conflicting columns ${makeGrammaticalList(
      error.error.fields,
    )}. Only one may be specified.`;
  } else if (error.type === "duplicate-columns") {
    title = "Duplicate column headers";
    description = `The uploaded CSV file "${filename}" contains duplicate columns.${makeDuplicatesString(
      error,
    )}`;
  } else if (error.type === "limit-exceeded") {
    title = "Import Limit Exceeded";
    description =
      "There are too many open import post sessions. Delete some before uploading another.";
  } else {
    title = "Unknown error";
    description = "An unknown error occurred";
  }

  return { title, description };
}

function makeDuplicatesString(error: DuplicateColumnsError) {
  return error.error.duplicates
    .map(([name, count]) => `${name} appears ${count} time(s).`)
    .join(" ");
}
