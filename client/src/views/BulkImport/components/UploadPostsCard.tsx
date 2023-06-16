import {
  Button,
  HStack,
  Link,
  ListItem,
  OrderedList,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FiDownload } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { DuplicateColumnsError, ServerError } from "../../../api/bulk";
import { Card } from "../../../components/Card";
import { CsvDropzone } from "../../../components/CsvDropzone";
import {
  generateNotification,
  NotificationType,
} from "../../../context/NotificationContext";
import { Paths } from "../../../routes";
import { makeGrammaticalList } from "../../../utils";
import { useIsDesktop } from "../../../hooks/desktop";

export function UploadPostsCard() {
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();
  const toast = useToast();

  const instructions = (
    <>
      <HStack justify={"space-between"}>
        <Text fontWeight={"medium"} fontSize={"xl"}>
          How to Use
        </Text>
        <Button
          size={"sm"}
          leftIcon={<FiDownload />}
          as={Link}
          href="/postdaddy-bulk-upload-template.csv"
          isExternal
          download
        >
          Download Template
        </Button>
      </HStack>
      <OrderedList spacing={1.5} listStylePosition={"inside"}>
        <ListItem>Download the CSV template file.</ListItem>
        <ListItem>
          With Excel or another spreadsheet program, add posts to the template.
          Each row represents one post. See the instructions below for how to
          use and format each column.
        </ListItem>
        <ListItem>Save or export the spreadsheet as a CSV file.</ListItem>
        <ListItem>
          Drag and drop or upload the completed CSV file below to begin the
          import process.
        </ListItem>
      </OrderedList>
    </>
  );

  return (
    <Card height={"100%"}>
      <Stack spacing={6}>
        {isDesktop && instructions}
        <CsvDropzone
          onUploadComplete={(sessionId, truncated) => {
            if (truncated) {
              generateNotification(
                {
                  title: "Import File Truncated",
                  description:
                    "PostDaddy supports a maximum of 500 posts per import. Upload the rest as seperate files.",
                  type: NotificationType.Warning,
                  hasClose: true,
                },
                toast,
                false
              );
            }
            navigate(Paths.ImportPostsConfirm + `?session=${sessionId}`);
          }}
          onUploadFailure={(error: ServerError | string, filename: string) => {
            const readableError = makeFriendlyCsvError(error, filename);
            generateNotification(
              {
                title: readableError.title,
                description: readableError.description,
                type: NotificationType.Error,
                hasClose: true,
              },
              toast,
              false
            );
          }}
          onDeleteClick={() => {}}
          dropzoneProps={{ centerProps: { height: "100%" } }}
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
    if (error.unknown.length > 0 && error.missing.length > 0) {
      description = `The uploaded CSV file "${filename}" is missing required columns (${makeGrammaticalList(
        error.missing
      )}) and contains invalid ones (${makeGrammaticalList(error.unknown)}).`;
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
  } else if (error.type === "conflict") {
    title = "Conflicting column headers";
    description = `The uploaded CSV file "${filename}" contains conflicting columns ${makeGrammaticalList(
      error.fields
    )}. Only one may be specified.`;
  } else if (error.type === "duplicate-columns") {
    title = "Duplicate column headers";
    description = `The uploaded CSV file "${filename}" contains duplicate columns.${makeDuplicatesString(
      error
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
  return error.duplicates
    .map(([name, count]) => `${name} appears ${count} time(s).`)
    .join(" ");
}
