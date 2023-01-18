import {
  Box,
  Button,
  Code,
  Grid,
  GridItem,
  Heading,
  HStack,
  Icon,
  IconButton,
  Link,
  ListItem,
  OrderedList,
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
import { FaMinus } from "react-icons/fa";
import { FiDownload, FiTrash2 } from "react-icons/fi";
import {
  useNavigate,
  useSearchParams,
  Link as ReactRouterLink,
} from "react-router-dom";
import {
  BulkImportSession,
  deleteImportSession,
  DuplicateColumnsError,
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
import { setPageTitle } from "../../utils";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

export function BulkImportHomeView() {
  const toast = useToast();
  const [openImportSessions, setOpenImportSessions] = React.useState<
    BulkImportSession[] | undefined | "failed"
  >();

  const navigate = useNavigate();

  React.useEffect(() => {
    setPageTitle("Import Posts");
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
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Stack spacing={6}>
            <Grid autoRows={"1fr"} templateColumns={"3fr 2fr"} gap={"10"}>
              <GridItem>
                <Stack height={"100%"} spacing={4}>
                  <Heading size={"xs"}>Upload Posts</Heading>
                  <Card height={"100%"}>
                    <Stack spacing={6}>
                      <HStack justify={"space-between"}>
                        <Text fontWeight={"medium"} fontSize={"xl"}>
                          How to Use
                        </Text>
                        <Button size={"sm"} leftIcon={<FiDownload />}>
                          Download Template
                        </Button>
                      </HStack>
                      <OrderedList spacing={1.5} listStylePosition={"inside"}>
                        <ListItem>Download the CSV template file.</ListItem>
                        <ListItem>
                          Add details for each post to the template. See
                          documentation below for instructions for each column.
                        </ListItem>
                        <ListItem>
                          If using spreadsheet software like Excel or Numbers,
                          save or export the file as a .CSV file.
                        </ListItem>
                        <ListItem>
                          Upload the completed CSV file below to begin the
                          import process.
                        </ListItem>
                      </OrderedList>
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
                            title = "Incorrect columns in CSV file";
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
                            description =
                              "Uploaded data could not be verified.";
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
                    </Stack>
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
                              as={ReactRouterLink}
                              to={
                                Paths.ImportPostsConfirm +
                                `?session=${session.import_id}`
                              }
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
                    <Tabs variant={"line"}>
                      <TabList>
                        <Tab>Individual Posts</Tab>
                      </TabList>
                      <TabPanels>
                        <TabPanel>
                          <Heading size={"xs"} mt={4} mb={5}>
                            Required Columns
                          </Heading>
                          <Box mb={8} overflowX="auto">
                            <RPTable
                              columns={requiredFieldColumns}
                              rows={requiredRows}
                              keyGetter={(row) => row.columnName}
                            />
                          </Box>
                          <Heading size={"xs"} mt={3} mb={5}>
                            Optional Columns
                          </Heading>
                          <Box overflowX="auto">
                            <RPTable
                              columns={optionalFieldColumns}
                              rows={optionalRows}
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

function makeDuplicatesString(error: DuplicateColumnsError) {
  return error.duplicates
    .map(([name, count]) => `${name} appears ${count} time(s).`)
    .join(" ");
}

interface InstructionRow {
  columnName: string;
  description: string | React.ReactElement;
  example: string;
  default?: string;
}

// TODO: Combine content and link fields since they're mutally exclusive anyway...

const requiredRows: InstructionRow[] = [
  {
    columnName: "title",
    description: "Title for the post.",
    example: "Look at this cute doggo!",
  },
  {
    columnName: "text",
    description: (
      <Stack spacing={4}>
        <Text>Text content for the post.</Text>
        <Text>
          If included, don't put content in the <Code>link</Code> field.
        </Text>
      </Stack>
    ),
    example: "This is my text...",
  },
  {
    columnName: "link",
    description: (
      <Stack spacing={4}>
        <Text>Link for the post.</Text>
        <Text>
          If included, don't put content in the <Code>content</Code> field.
        </Text>
      </Stack>
    ),
    example: "https://i.imgur.com/12345",
  },
  {
    columnName: "subreddit",
    description: "Name of the subreddit to submit the post to.",
    example: "funny or r/funny",
  },
  {
    columnName: "account",
    description: "Name of the linked Reddit account to post with.",
    example: "ExcellentBathTub or u/ExcellentBathTub",
  },
  {
    columnName: "post_at",
    description:
      "Time at which to submit the post, or a value for the magic scheduler.",
    example: "TBD",
  },
];

const optionalRows: InstructionRow[] = [
  {
    columnName: "flair",
    description: "Title of the flair to assign to the post.",
    example: "TBD",
  },
  {
    columnName: "send_replies",
    description: "Sends all post comments to the inbox.",
    default: "true",
    example: "TBD",
  },
  {
    columnName: "nsfw",
    description: "Marks a post as NSFW (Not Safe for Work).",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "spoiler",
    description:
      "Marks a post as containing a spoiler. Not available on all subreddits.",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "oc",
    description:
      "Marks a post as being original content. Not available on all subreddits.",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "delete_after",
    description: (
      <Stack spacing={4}>
        <Text>Amount of time after which to delete a post.</Text>
        <Text>
          If <Code>delete_if_below</Code> is specified, it will delete only if
          the score is less than the amount specified in the field.
        </Text>
      </Stack>
    ),
    example: "TBD",
  },
  {
    columnName: "delete_if_below",
    description: (
      <Stack spacing={4}>
        <Text>
          Minimum score required to not delete the post in the duration
          specified by <Code>delete_after</Code>.
        </Text>
        <Text>
          <Code>delete_after</Code> must be specified to use this field.
        </Text>
      </Stack>
    ),
    example: "TBD",
  },
  {
    columnName: "comment",
    description:
      "Comment added to the post immediately after the post is published. Made by the same user making the post. Leave empty for no comment.",
    example: "TBD",
  },
  // {
  //   columnName: "comment_user",
  //   description: (
  //     <Stack spacing={4}>
  //       <Text>Name of the account with which to post the comment.</Text>
  //       <Text>
  //         If not specified, defaults to the user selected in the{" "}
  //         <Code>account</Code> field.
  //       </Text>
  //     </Stack>
  //   ),
  //   example: "TBD",
  // },
];

const requiredFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Description",
    transformer: (row) =>
      typeof row.description === "string" ? (
        <Text>{row.description}</Text>
      ) : (
        row.description
      ),
    whiteSpace: "normal",
    minWidth: "250px",
  },
  {
    header: "Example",
    transformer: (row) => <Text>{row.example}</Text>,
    whiteSpace: "normal",
  },
];

const optionalFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Default Value (if empty)",
    transformer: (row) =>
      row.default ? <Code>{row.default}</Code> : <Icon as={FaMinus} />,
  },
  {
    header: "Description",
    transformer: (row) =>
      typeof row.description === "string" ? (
        <Text>{row.description}</Text>
      ) : (
        row.description
      ),
    whiteSpace: "normal",
    minWidth: "250px",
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
      }${items.length > 2 ? "," : ""} `;
    }
  }

  return result;
}
