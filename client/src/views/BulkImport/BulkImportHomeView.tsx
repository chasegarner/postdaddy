import {
  Box,
  Code,
  Grid,
  GridItem,
  Heading,
  Icon,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaCheck } from "react-icons/fa";
import { FiX } from "react-icons/fi";
import { ServerError } from "../../api/bulk";
import { Card } from "../../components/Card";
import { CsvDropzone } from "../../components/CsvDropzone";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { PostStub } from "../../model/posts";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

interface Props {
  onImportUploaded: (sessionId: string) => void;
}

export function BulkImportHomeView(props: Props) {
  const toast = useToast();
  return (
    <Stack spacing={6}>
      <Grid templateColumns={"5fr 3fr"} gap={"12"}>
        <GridItem>
          <Stack spacing={4}>
            <Heading size={"xs"}>Upload Posts</Heading>
            <Card>
              <CsvDropzone
                onUploadComplete={(postData) =>
                  props.onImportUploaded(postData)
                }
                onUploadFailure={(
                  error: ServerError | string,
                  filename: string
                ) => {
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
            </Card>
          </Stack>
        </GridItem>
        <GridItem>
          <Stack as="section" spacing="4">
            <HeadingGroup title="Import History" size="xs" />
            <Card>Something will go here</Card>
          </Stack>
        </GridItem>
      </Grid>
      <Stack as="section" spacing="4">
        <HeadingGroup title="Instructions" size="xs" />
        <Card>
          <Stack>
            <Box>
              <Tabs variant={"enclosed"}>
                <TabList>
                  <Tab>Individual Posts</Tab>
                </TabList>
                <TabPanels>
                  <TabPanel>
                    <RPTable
                      columns={instructionColumns}
                      rows={instructionRows}
                    />
                  </TabPanel>
                </TabPanels>
              </Tabs>
            </Box>
          </Stack>
        </Card>
      </Stack>
    </Stack>
  );
}

interface InstructionRow {
  columnName: string;
  description: string | React.ReactElement;
  required: boolean;
  example: string;
}

// TODO: Combine content and link fields since they're mutally exclusive anyway...

const instructionRows: InstructionRow[] = [
  {
    columnName: "title",
    description: "The title of the post.",
    required: true,
    example: "Look at this cute pupper! :D",
  },
  {
    columnName: "content",
    description: (
      <Text>
        Text content for the post. If included, don't include the{" "}
        <Code>link</Code> field.
      </Text>
    ),
    required: true,
    example: "This is my text...",
  },
  {
    columnName: "link",
    description: (
      <Text>
        Link for the post. If included, don't include the <Code>content</Code>{" "}
        field.
      </Text>
    ),
    required: true,
    example: "https://i.imgur.com/12345",
  },
  {
    columnName: "subreddit",
    description: "The name of the subreddit to submit the post to.",
    required: true,
    example: "funny or r/funny",
  },
  {
    columnName: "account",
    description: "Name of the linked Reddit account to post with.",
    required: true,
    example: "ExcellentBathTub or u/ExcellentBathTub",
  },
  {
    columnName: "post_at",
    description:
      "Time at which to submit the post, or a value for the magic scheduler.",
    required: true,
    example: "TBD",
  },
];

const instructionColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Required?",
    transformer: (row) => <Icon as={row.required ? FaCheck : FiX} />,
  },
  {
    header: "Description",
    transformer: (row) =>
      typeof row.description === "string" ? (
        <Text>{row.description}</Text>
      ) : (
        row.description
      ),
  },
  {
    header: "Example",
    transformer: (row) => <Text>{row.example}</Text>,
  },
];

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
