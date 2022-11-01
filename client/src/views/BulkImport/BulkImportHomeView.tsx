import {
  Box,
  Button,
  Code,
  Divider,
  Grid,
  GridItem,
  Heading,
  HStack,
  Icon,
  IconButton,
  Link,
  Skeleton,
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
import { FiDownload, FiTrash2, FiX } from "react-icons/fi";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  BulkImportSession,
  deleteImportSession,
  getOpenImportSessions,
  ServerError,
} from "../../api/bulk";
import { Card } from "../../components/Card";
import { CsvDropzone } from "../../components/CsvDropzone";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { Paths } from "../../routes";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

export function BulkImportHomeView() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [openImportSessions, setOpenImportSessions] = React.useState<
    BulkImportSession[] | undefined | "failed"
  >();

  const navigate = useNavigate();

  React.useEffect(() => {
    getSessions();
  }, []);

  async function getSessions() {
    const [success, response] = await getOpenImportSessions();
    if (success) {
      setOpenImportSessions(response.sessions);
    } else {
      setOpenImportSessions("failed");
    }
  }

  return (
    <>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      >
        <HeadingGroup
          title="Bulk Scheduler"
          description="Import posts in bulk with a spreadsheet."
        />
        <Button size={"sm"} leftIcon={<FiDownload />}>
          Download Template
        </Button>
      </Stack>
      <Divider mb={4} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Stack spacing={6}>
            <Grid autoRows={"1fr"} templateColumns={"3fr 2fr"} gap={"10"}>
              <GridItem>
                <Stack height={"100%"} spacing={4}>
                  <Heading size={"xs"}>Upload Posts</Heading>
                  <Card height={"100%"}>
                    <CsvDropzone
                      onUploadComplete={(sessionId) =>
                        navigate(
                          Paths.ImportPostsConfirm + `?session=${sessionId}`
                        )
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
                          if (
                            error.unknown.length > 0 &&
                            error.missing.length > 0
                          ) {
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
                      onDeleteClick={() => {}}
                      dropzoneProps={{ centerProps: { height: "100%" } }}
                    />
                  </Card>
                </Stack>
              </GridItem>
              <GridItem>
                <Stack as="section" height={"100%"} spacing="4">
                  <HeadingGroup title="Import History" size="xs" />
                  <Card height={"100%"}>
                    <Stack>
                      <Text fontWeight={"medium"}>Incomplete Imports</Text>
                      {openImportSessions === undefined && (
                        <Stack pt={2} spacing={4}>
                          <Skeleton height={6} />
                          <Skeleton height={6} />
                          <Skeleton height={6} />
                        </Stack>
                      )}
                      {openImportSessions !== "failed" &&
                        openImportSessions !== undefined &&
                        openImportSessions.map((session) => (
                          <HStack key={session.import_id}>
                            <Link
                              onClick={() => {
                                navigate(
                                  Paths.ImportPostsConfirm +
                                    `?session=${session.import_id}`
                                );
                              }}
                            >
                              {session.from_filename} - {session.upload_date}
                            </Link>
                            <IconButton
                              variant={"ghost"}
                              icon={<FiTrash2 />}
                              size={"xs"}
                              aria-label={`Delete import ${session.from_filename}`}
                              onClick={async () => {
                                const [success, response] =
                                  await deleteImportSession(session.import_id);
                                if (success) {
                                  generateNotification(
                                    {
                                      title: "Incomplete import removed.",
                                      description: `Removed import successfully.`,
                                      type: NotificationType.Success,
                                      hasClose: true,
                                    },
                                    toast
                                  );
                                  await getSessions();
                                } else {
                                  showApiError(
                                    toast,
                                    "Failed to delete import session.",
                                    response
                                  );
                                }
                              }}
                            />
                          </HStack>
                        ))}
                    </Stack>
                  </Card>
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
                          <Box overflowX="auto">
                            <RPTable
                              columns={instructionColumns}
                              rows={instructionRows}
                              keyGetter={(row) => row.columnName}
                            />
                          </Box>
                        </TabPanel>
                      </TabPanels>
                    </Tabs>
                  </Box>
                </Stack>
              </Card>
            </Stack>
          </Stack>
        </Box>
      </Box>
    </>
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
    example: "Look at this cute doggo!",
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
