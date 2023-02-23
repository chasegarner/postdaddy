import {
  Button,
  ButtonGroup,
  Container,
  Flex,
  Heading,
  HStack,
  Icon,
  IconButton,
  Spinner,
  Stack,
  Text,
  Tooltip,
  useToast,
} from "@chakra-ui/react";
import update from "immutability-helper";
import { DateTime } from "luxon";
import React from "react";
import {
  CgChevronLeft,
  CgChevronRight,
  CgPushChevronLeft,
  CgPushChevronRight,
} from "react-icons/cg";
import {
  FaCheck,
  FaFileImport,
  FaMinus,
  FaTimes,
  FaTrashRestore,
} from "react-icons/fa";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import {
  confirmPendingPosts,
  deleteImportSession,
  deletePendingPost,
  GetImportedPostsResponse,
  getPendingPosts,
} from "../../api/bulk";
import { useActionModal } from "../../components/ActionDialog";
import { HelpCircle } from "../../components/HelpCircle";
import RPTable, { Column, FloatingColumn } from "../../components/RPTable";
import { showApiError } from "../../context/NotificationContext";
import { useDatePreferences } from "../../context/UserInfoContext";
import {
  PostBodyContents,
  PostBodyContentsUiLayer,
  PostStub,
  ValidatedPostStub,
} from "../../model/posts";
import {
  UpdatePostDialogContents,
  UpdatePostDialogContentsProps,
} from "../CreateView/UpdatePostDialog";
import { PostPreview } from "../ScheduledPosts/PostPreview";
import * as Yup from "yup";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Paths } from "../../routes";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { LoadingView } from "../LoadingView";
import { setPageTitle } from "../../utils";
import { buildFlair } from "../CreateView/components/FlairSelect";

export function BulkImportConfirmView() {
  const toast = useToast();

  const { timezone, use24HourTime } = useDatePreferences();

  const { showModal, pushModal } = useActionModal();
  const navigate = useNavigate();

  const [pageNumber, _setPageNumber] = React.useState(0);
  const [hideValidRows, setHideValidRows] = React.useState(false);

  const [params, setParams] = useSearchParams();
  const importId = params.get("session");

  function returnHome() {
    navigate(Paths.ImportPosts);
  }

  const normalizedTimezone =
    timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const [importSessionResponse, setImportSessionResponse] = React.useState<
    GetImportedPostsResponse | undefined
  >(undefined);

  const postData = importSessionResponse?.posts;

  if (importId === null) {
    return null;
  }

  async function loadPosts() {
    if (importId == null) {
      returnHome();
      return;
    }
    const [success, response] = await getPendingPosts(
      importId,
      normalizedTimezone
    );
    if (success) {
      setImportSessionResponse(response);
    } else {
      showApiError(toast, "Failed to load imported posts.", response);
      returnHome();
    }
  }

  async function deleteSession(importId: string) {
    setImportSessionResponse(undefined);
    const [success, response] = await deleteImportSession(importId);
    if (!success) {
      showApiError(toast, "Failed to delete import session.", response);
    }
    returnHome();
  }

  function displayDateField(stub: ValidatedPostStub) {
    if (stub.display?.loading_time === true) {
      return <Spinner size={"sm"} />;
    }
    return transformDate(stub.data);
  }

  function transformDate(stub: PostStub) {
    const date = stub.scheduled_date;
    const userLang = navigator.language;
    const display = DateTime.fromISO(date).setLocale(userLang).toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
      timeZone: "utc",
    });
    return display;
  }

  React.useEffect(() => {
    setPageTitle("Import Posts");
    loadPosts();
  }, []);

  if (!postData) {
    return <LoadingView />;
  }

  const usingFlair =
    postData.find((post) => post.data.content.flair !== null) !== undefined;
  const usingDeletions =
    postData.find((post) => post.data.deletion_options != null) !== undefined;
  const usingComments =
    postData.find((post) =>
      post.data.content.comments ? post.data.content.comments.length > 0 : false
    ) !== undefined;
  const usingOc =
    postData.find((post) => post.data.content.original_content === true) !==
    undefined;
  const usingSpoilers =
    postData.find((post) => post.data.content.spoilers === true) !== undefined;

  const columns: Column<ValidatedPostStub, string[]>[] = [
    {
      header: "Content",
      errors: (stub) =>
        stub.data.errors?.title ||
        stub.data.errors?.content ||
        stub.data.errors?.link,
      transformer: (stub) => {
        const title =
          stub.data.content.title.trim() === ""
            ? "(empty)"
            : stub.data.content.title;
        const contents = buildContentField(stub);
        return (
          <PostPreview
            title={title}
            contents={contents}
            showPreview={true}
            nsfw={stub.data.content.nsfw}
            titleError={stub.data.errors?.title?.join("; ")}
            contentError={
              stub.data.errors?.content?.join("; ") ||
              stub.data.errors?.link?.join("; ")
            }
          />
        );
      },
    },
    {
      header: "Subreddit",
      errors: (stub) => stub.data.errors?.subreddit,
      transformer: (stub) => {
        return `r/${stub.data.content.subreddit}`;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`r/${stub.data.content.subreddit}`}
          errors={errors}
        />
      ),
    },
    {
      header: "Account",
      errors: (stub) => stub.data.errors?.account,
      transformer: (stub) => {
        return stub.data.account;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent content={stub.data.account} errors={errors} />
      ),
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (stub) => displayDateField(stub),
      errors: (stub) => stub.data.errors?.scheduled_date,
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={displayDateField(stub)}
          errors={errors}
        />
      ),
    },
    {
      header: "Send Replies",
      errors: (stub) => stub.data.errors?.send_replies,
      transformer: (stub) => {
        return (
          <BooleanDisplay value={stub.data.content.send_replies_to_inbox} />
        );
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.content.send_replies_to_inbox}`}
          errors={errors}
        />
      ),
      align: "center",
    },
    {
      header: "NSFW",
      errors: (stub) => stub.data.errors?.nsfw,
      transformer: (stub) => {
        return <BooleanDisplay value={stub.data.content.nsfw} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.content.nsfw}`}
          errors={errors}
        />
      ),
      align: "center",
    },
  ];

  if (usingSpoilers) {
    columns.push({
      header: "Spoilers",
      errors: (stub) => stub.data.errors?.spoiler,
      transformer: (stub) => {
        return <BooleanDisplay value={stub.data.content.spoilers} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.content.spoilers}`}
          errors={errors}
        />
      ),
      align: "center",
    });
  }

  if (true) {
    columns.push({
      header: "OC",
      errors: (stub) => stub.data.errors?.oc,
      transformer: (stub) => {
        return <BooleanDisplay value={stub.data.content.original_content} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.content.original_content}`}
          errors={errors}
        />
      ),
      align: "center",
    });
  }

  if (usingFlair) {
    columns.push({
      header: "Flair",
      errors: (stub) => stub.data.errors?.account,
      transformer: (stub) => {
        return stub.display?.flair
          ? buildFlair(stub.display.flair)
          : stub.data.content.flair;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={stub.data.content.flair}
          errors={errors}
        />
      ),
    });
  }

  if (usingComments) {
    columns.push({
      header: "Comment",
      maxWidth: "sm",
      errors: (stub) => stub.data.errors?.comment,
      transformer: (stub) => {
        return stub.data.content.comments?.[0]?.body ?? <Icon as={FaMinus} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={stub.data.content.comments?.[0]?.body}
          errors={errors}
        />
      ),
    });
  }

  if (usingDeletions) {
    columns.push({
      header: "Delete After",
      errors: (stub) => stub.data.errors?.delete_after,
      transformer: (stub) => {
        return (
          <BasicTimeDisplay
            hours={stub.data.deletion_options?.interval_in_hours}
          />
        );
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.deletion_options!.interval_in_hours!}`}
          errors={errors}
        />
      ),
    });
    columns.push({
      header: "Delete If Less Than",
      errors: (stub) => stub.data.errors?.deletion_threshold,
      transformer: (stub) => {
        const threshold = stub.data.deletion_options?.karma_threshold;
        return typeof threshold === "number" ? (
          `${threshold} point${threshold === 1 ? "" : "s"}`
        ) : (
          <Icon as={FaMinus} />
        );
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldComponent
          content={`${stub.data.deletion_options!.karma_threshold!}`}
          errors={errors}
        />
      ),
    });
  }

  const leftFloatingColumn: FloatingColumn<ValidatedPostStub> = {
    header: "#",
    builder: (row) => `${row.data.csv_index}`,
  };

  function updateRow(postStub: ValidatedPostStub, index: number) {
    setImportSessionResponse(
      update(importSessionResponse, {
        posts: {
          [index - 1]: {
            $set: postStub,
          },
        },
      })
    );
  }

  const rightFloatingColumn: FloatingColumn<ValidatedPostStub> = {
    builder: (row) => (
      <>
        <ButtonGroup>
          {row.data.marked_as_scheduled && (
            <Stack pl={8} justify={"center"} align={"center"}>
              <Tooltip label="Previously imported.">
                <span>
                  <Icon
                    boxSize={5}
                    flexGrow={1}
                    color="green.500"
                    as={FaCheck}
                  />
                </span>
              </Tooltip>
            </Stack>
          )}
          {!row.data.marked_as_deleted && !row.data.marked_as_scheduled && (
            <>
              <IconButton
                aria-label={`Edit row ${row.data.csv_index}`}
                icon={<FiEdit />}
                isDisabled={row.display?.loading_time === true}
                onClick={() => {
                  const ownProps: UpdatePostDialogContentsProps<CreateStandalonePostSchema> =
                    {
                      initialValues: convertPostStubToYupFormat(
                        row,
                        normalizedTimezone
                      ),
                      importId: importId,
                      index: row.data.csv_index,
                      initialFlair: row.display?.flair ?? null,
                      updateRow,
                    };
                  return pushModal(UpdatePostDialogContents, ownProps);
                }}
              />
              <IconButton
                aria-label={`Delete row ${row.data.csv_index}`}
                icon={<FiTrash2 />}
                onClick={async () => {
                  setImportSessionResponse(
                    update(importSessionResponse, {
                      posts: {
                        [row.data.csv_index - 1]: {
                          $set: {
                            ...row,
                            data: { ...row.data, marked_as_deleted: true },
                          },
                        },
                      },
                    })
                  );
                  const [success, response] = await deletePendingPost(
                    importSessionResponse.session.import_id,
                    row.data.csv_index
                  );
                  if (!success) {
                    showApiError(toast, "Failed to delete rows.", response);
                    setImportSessionResponse(
                      update(importSessionResponse, {
                        posts: {
                          [row.data.csv_index - 1]: {
                            $set: {
                              ...row,
                              data: { ...row.data, marked_as_deleted: false },
                            },
                          },
                        },
                      })
                    );
                  }
                }}
              />
            </>
          )}
          {row.data.marked_as_deleted && (
            <IconButton
              aria-label={`Restore row ${row.data.csv_index}`}
              icon={<FaTrashRestore />}
            />
          )}
        </ButtonGroup>
      </>
    ),
  };

  const nonDeletedPosts = postData.filter(
    (post) =>
      post.data.marked_as_deleted === false && !post.data.marked_as_scheduled
  );

  const validCount = nonDeletedPosts.filter(
    (item) =>
      (item.data.errors === undefined || item.data.errors === null) &&
      !item.data.marked_as_scheduled
  ).length;
  const invalidCount = nonDeletedPosts.length - validCount;
  const allValid = validCount === nonDeletedPosts.length;
  const canSubmit = validCount > 0;
  const postsModifiedCount = nonDeletedPosts.filter(
    (post) => post.data.edited_after_upload === true
  ).length;

  async function showConfirmImportDialog(importId: string) {
    return showModal({
      title: `Import ${validCount} posts?`,
      children: (
        <Stack>
          <Text>
            {`${validCount} ${validCount === 1 ? "post" : "posts"}`} will be
            scheduled immediately.
          </Text>
          {!allValid && (
            <Text>
              {`${invalidCount} ${
                invalidCount === 1 ? "post has" : "posts have"
              }`}{" "}
              errors and will be ignored.
            </Text>
          )}
        </Stack>
      ),
      actionButtonText: `Import ${validCount} ${
        validCount === 1 ? "Post" : "Posts"
      }`,
      actionButtonProps: {
        leftIcon: <FaFileImport />,
      },
      action: async (close, setLoading) => {
        setLoading(true);
        const [success, response] = await confirmPendingPosts(
          importId,
          normalizedTimezone
        );
        if (!success) {
          showApiError(toast, "Failed to schedule posts.", response);
        } else {
          returnHome();
        }
        close();
      },
    });
  }

  async function showCancelImportDialog(
    importResponse: GetImportedPostsResponse
  ) {
    if (postsModifiedCount > 0) {
      showModal({
        title: "Cancel Import Session?",
        children: (
          <Stack>
            <Text>Cancel the current import session?</Text>
            <Text>
              {postsModifiedCount}{" "}
              {postsModifiedCount === 1 ? "post has" : "posts have"} been
              modified since the source file "
              {importResponse.session.from_filename}" was uploaded. Any changes
              you've made to imported posts will be deleted.
            </Text>
            <Text>
              Alternatively, you can save any changes you've made and return to
              this screen via the main Bulk Scheduler view later.
            </Text>
          </Stack>
        ),
        actionButtonText: "Cancel and Delete Imports",
        actionButtonProps: {
          colorScheme: "red",
          leftIcon: <FiTrash2 />,
        },
        cancelButtonText: "Don't Cancel Imports",
        action: async (close, setLoading) => {
          await deleteSession(importResponse.session.import_id);
          close();
        },
      });
    } else {
      deleteSession(importResponse.session.import_id);
    }
  }

  const firstRow = pageNumber * 100;
  const lastRow = (pageNumber + 1) * 100;

  const allNonDeletedRows = postData.filter(
    (row) => row.data.marked_as_deleted === false
  );
  const visibleRows = allNonDeletedRows.slice(firstRow, lastRow);

  const visibleCount = visibleRows.length;
  const allCount = allNonDeletedRows.length;

  const reportedLastRow = Math.min(lastRow, visibleCount + firstRow);

  const maxPageNumber = Math.floor((allNonDeletedRows.length - 1) / 100);

  function setPageNumber(newPageNumber: number) {
    if (newPageNumber < 0) {
      _setPageNumber(0);
    } else {
      if (newPageNumber > maxPageNumber) {
        _setPageNumber(maxPageNumber);
      } else {
        _setPageNumber(newPageNumber);
      }
    }
  }

  return (
    <ProcessLayout
      title={importSessionResponse.session.from_filename}
      backButtonText="Finish later"
      backButtonAction={returnHome}
    >
      <Stack
        minH={"0"}
        flex="1 1 auto"
        justify={"space-between"}
        spacing={"20"}
      >
        <Container flex={0} mt={8}>
          <Stack align={"center"}>
            <Heading size="xs">Uploaded {postData.length} post(s)</Heading>
            <Text>
              You can import all valid posts or make corrections below.
            </Text>
            <HStack pt={4} justify={"space-between"}>
              <Stack direction={{ base: "column", md: "row-reverse" }}>
                <Button
                  colorScheme={allValid ? "blue" : "yellow"}
                  leftIcon={<FaFileImport />}
                  isDisabled={!canSubmit}
                  onClick={async () => await showConfirmImportDialog(importId)}
                >
                  {allValid
                    ? "Import Posts"
                    : `Import ${validCount} Valid Posts`}
                </Button>
                <Button
                  colorScheme="red"
                  leftIcon={<FiTrash2 />}
                  onClick={async () =>
                    await showCancelImportDialog(importSessionResponse)
                  }
                >
                  Cancel Import
                </Button>
              </Stack>
            </HStack>
          </Stack>
        </Container>
        <Stack spacing={0} minH={"0"} flex={1}>
          <HStack mx={6} justify={"space-between"} flex={0}>
            <HStack></HStack>
            <HStack>
              <Text mr={4} fontSize={"sm"} color={"gray.500"}>
                Showing rows {firstRow + 1}-{reportedLastRow} of {allCount}
              </Text>
              <IconButton
                variant={"ghost"}
                aria-label="First page"
                icon={<CgPushChevronLeft />}
                onClick={() => setPageNumber(0)}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Previous page"
                icon={<CgChevronLeft />}
                onClick={() => setPageNumber(pageNumber - 1)}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Next page"
                icon={<CgChevronRight />}
                onClick={() => setPageNumber(pageNumber + 1)}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Last page"
                icon={<CgPushChevronRight />}
                onClick={() => setPageNumber(maxPageNumber)}
              />
            </HStack>
          </HStack>
          <Flex flex={1} overflowX="auto" overflowY={"auto"}>
            <RPTable
              columns={columns}
              rows={visibleRows}
              keyGetter={(row) => row.data.id}
              leftFloatColumn={leftFloatingColumn}
              rightFloatColumn={rightFloatingColumn}
              stickyHeaders={true}
              // tableProps={{variant: "striped"}}
            ></RPTable>
          </Flex>
        </Stack>
      </Stack>
    </ProcessLayout>
  );
}

function substituteEmptyStringIfNecessary(value: string) {
  if (value.trim() === "") {
    return <Text as="i">{"(empty)"}</Text>;
  }
  return value;
}

interface InvalidFieldProps {
  content: JSX.Element | string | null | undefined;
  errors: string[] | undefined;
}

function InvalidFieldComponent(props: InvalidFieldProps) {
  if (
    props.content === undefined ||
    props.errors === undefined ||
    props.content === null
  ) {
    return null;
  }
  return (
    <HStack spacing={3}>
      <Text fontWeight={"bold"} color={"red.500"}>
        {typeof props.content === "string" &&
          substituteEmptyStringIfNecessary(props.content)}
        {typeof props.content !== "string" && props.content}
      </Text>
      <HelpCircle helpContent={props.errors.join("; ")} />
    </HStack>
  );
}

interface BooleanDisplayProps {
  value: boolean | undefined;
}

function BooleanDisplay(props: BooleanDisplayProps) {
  if (props.value) {
    return <Icon as={FaCheck} />;
  } else if (props.value === false) {
    return <Icon as={FaTimes} />;
  }
  return <Icon as={FaMinus} />;
}

interface BasicTimeDisplayProps {
  hours: number | undefined;
}

function BasicTimeDisplay(props: BasicTimeDisplayProps) {
  if (props.hours === undefined) {
    return <Icon as={FaMinus} />;
  }

  if (props.hours < 24) {
    return <>{`${props.hours} hour${props.hours === 1 ? "" : "s"}`}</>;
  }
  const days = Math.floor(props.hours / 24);
  const hours = props.hours % 24;

  if (hours === 0) {
    return <>{`${days} day${days === 1 ? "" : "s"}`}</>;
  }

  return (
    <>{`${days} day${days === 1 ? "" : "s"}, ${hours} hour${
      hours === 1 ? "" : "s"
    }`}</>
  );
}

function convertPostStubToYupFormat(
  stub: ValidatedPostStub,
  timezone: string
): Yup.InferType<CreateStandalonePostSchema> {
  const postData = stub.data;
  const date = postData.scheduled_date;
  const userLang = navigator.language;
  const display = DateTime.fromISO(date, {
    zone: "UTC",
  }).setZone(timezone, {
    keepLocalTime: true,
  });

  const hour = display.isValid ? display.get("hour") : undefined;
  const minute = display.isValid ? display.get("minute") : undefined;

  const day = display.isValid
    ? display.set({ hour: 0, minute: 0 }).toJSDate()
    : undefined;

  const { type } = buildContentField(stub);

  return {
    title: postData.content.title,
    text: postData.content.text,
    link: postData.content.link ?? "",
    fileId: postData.content.file_id ?? "",
    subreddit: postData.content.subreddit,
    nsfw: postData.content.nsfw,
    originalContent: postData.content.original_content,
    spoilers: postData.content.spoilers,
    repliesToInbox: postData.content.send_replies_to_inbox,
    hour: hour as number,
    minute,
    day: day as Date,
    type,
    account: postData.account,
    autodeletionKarmaThreshold:
      postData.deletion_options?.karma_threshold ?? 10,
    autodeletionIntervalInHours:
      postData.deletion_options?.interval_in_hours ?? 24,
    postDeletionEnabled: postData.deletion_options !== null,
    postDeletionKarmaThresholdEnabled:
      typeof postData.deletion_options?.karma_threshold === "number",
    addComment: postData.content.comments
      ? postData.content.comments.length > 0
      : false,
    comment: postData.content.comments?.[0]?.body ?? "",
    flairId: postData.content.flair ?? undefined,
  };
}

function buildContentField(stub: ValidatedPostStub): PostBodyContentsUiLayer {
  if (stub.data.content.link !== null) {
    return {
      type: "link",
      link: stub.data.content.link,
    };
  } else if (stub.data.content.file_id !== null) {
    if (stub.display?.media_file_info === undefined) {
      return {
        type: "media",
        info: null,
      };
    }
    return {
      type: "media",
      info: {
        file_id: stub.data.content.file_id,
        content_type: stub.display?.media_file_info?.content_type,
        transforms: stub.display?.media_file_info?.transforms,
      },
    };
  } else {
    return {
      type: "text",
      text: stub.data.content.text ?? "",
    };
  }
}
