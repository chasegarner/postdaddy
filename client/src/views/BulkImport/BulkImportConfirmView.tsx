import {
  Box,
  Button,
  ButtonGroup,
  Center,
  Flex,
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
  FaArrowLeft,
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
import { useUserInfo } from "../../context/UserInfoContext";
import { PostStub } from "../../model/posts";
import {
  UpdatePostDialogContents,
  UpdatePostDialogContentsProps,
} from "../CreateView/UpdatePostDialog";
import { PostPreview } from "../ScheduledPosts/PostPreview";
import * as Yup from "yup";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Paths } from "../../routes";

export function BulkImportConfirmView() {
  const toast = useToast();
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const { showModal, pushModal } = useActionModal();
  const navigate = useNavigate();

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
      hour12: use12Hour,
      timeZone: "utc",
    });
    return display;
  }

  React.useEffect(() => {
    loadPosts();
  }, []);

  if (!postData) {
    return (
      <Center height="10vh">
        <Spinner size={"xl"} />
      </Center>
    );
  }

  const usingFlair =
    postData.find((post) => post.contents.flair !== null) !== undefined;
  const usingDeletions =
    postData.find((post) => post.deletion_options != null) !== undefined;
  const usingComments =
    postData.find((post) => post.contents.comment != null) !== undefined;
  const usingOc =
    postData.find((post) => post.contents.original_content === true) !==
    undefined;
  const usingSpoilers =
    postData.find((post) => post.contents.spoilers === true) !== undefined;

  const columns: Column<PostStub>[] = [
    {
      header: "Content",
      isValid: (data) => data.errors?.title === undefined,
      transformer: (data) => {
        const title =
          data.contents.title.trim() === "" ? "(empty)" : data.contents.title;
        return (
          <PostPreview
            title={title}
            link={data.contents.link}
            excerpt={data.contents.content}
            showPreview={true}
            nsfw={data.contents.nsfw}
            titleError={data.errors?.title?.join("; ")}
            contentError={
              data.errors?.content?.join("; ") || data.errors?.link?.join("; ")
            }
          />
        );
      },
    },
    {
      header: "Subreddit",
      isValid: (data) => data.errors?.subreddit === undefined,
      transformer: (data) => {
        return `r/${data.contents.subreddit}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`r/${data.contents.subreddit}`}
          errors={data.errors!.subreddit!}
        />
      ),
    },
    {
      header: "Account",
      isValid: (data) => data.errors?.account === undefined,
      transformer: (data) => {
        return data.account;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={data.account}
          errors={data.errors!.account!}
        />
      ),
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (data) => transformDate(data),
      isValid: (data) => data.errors?.scheduled_date === undefined,
      invalidTransformer: (data, index) => (
        <InvalidFieldComponent
          content={transformDate(data)}
          errors={data.errors!.scheduled_date!}
        />
      ),
    },
    {
      header: "Send Replies",
      isValid: (data) => data.errors?.send_replies === undefined,
      transformer: (data) => {
        return <BooleanDisplay value={data.contents.send_replies_to_inbox} />;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.send_replies_to_inbox}`}
          errors={data.errors!.send_replies!}
        />
      ),
      align: "center",
    },
    {
      header: "NSFW",
      isValid: (data) => data.errors?.nsfw === undefined,
      transformer: (data) => {
        return <BooleanDisplay value={data.contents.nsfw} />;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.nsfw}`}
          errors={data.errors!.nsfw!}
        />
      ),
      align: "center",
    },
  ];

  if (usingSpoilers) {
    columns.push({
      header: "Spoilers",
      isValid: (data) => data.errors?.spoiler === undefined,
      transformer: (data) => {
        return <BooleanDisplay value={data.contents.spoilers} />;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.spoilers}`}
          errors={data.errors!.spoiler!}
        />
      ),
      align: "center",
    });
  }

  if (usingOc) {
    columns.push({
      header: "OC",
      isValid: (data) => data.errors?.oc === undefined,
      transformer: (data) => {
        return `${data.contents.original_content}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.original_content}`}
          errors={data.errors!.oc!}
        />
      ),
      align: "center",
    });
  }

  if (usingFlair) {
    columns.push({
      header: "Flair",
      isValid: (data) => data.errors?.account === undefined,
      transformer: (data) => {
        return data.contents.flair;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={data.contents.flair}
          errors={data.errors!.flair!}
        />
      ),
    });
  }

  if (usingComments) {
    columns.push({
      header: "Comment",
      maxWidth: "sm",
      isValid: (data) => data.errors?.comment === undefined,
      transformer: (data) => {
        return data.contents.comment ?? <Icon as={FaMinus} />;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={data.contents.comment}
          errors={data.errors!.comment!}
        />
      ),
    });
  }

  if (usingDeletions) {
    columns.push({
      header: "Delete After",
      isValid: (data) => data.errors?.delete_after === undefined,
      transformer: (data) => {
        return (
          <BasicTimeDisplay hours={data.deletion_options?.interval_in_hours} />
        );
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.deletion_options!.interval_in_hours!}`}
          errors={data.errors!.delete_after!}
        />
      ),
    });
    columns.push({
      header: "Delete If Less Than",
      isValid: (data) => data.errors?.deletion_threshold === undefined,
      transformer: (data) => {
        const threshold = data.deletion_options?.karma_threshold;
        return typeof threshold === "number" ? (
          `${threshold} point${threshold === 1 ? "" : "s"}`
        ) : (
          <Icon as={FaMinus} />
        );
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.deletion_options!.karma_threshold!}`}
          errors={data.errors!.deletion_threshold!}
        />
      ),
    });
  }

  const leftFloatingColumn: FloatingColumn<PostStub> = {
    header: "#",
    builder: (row) => `${row.csv_index}`,
  };

  function updateRow(postStub: PostStub, index: number) {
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

  const rightFloatingColumn: FloatingColumn<PostStub> = {
    builder: (row) => (
      <>
        <ButtonGroup>
          {row.marked_as_scheduled && (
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
          {!row.marked_as_deleted && !row.marked_as_scheduled && (
            <>
              <IconButton
                aria-label={`Edit row ${row.csv_index}`}
                icon={<FiEdit />}
                onClick={() => {
                  const ownProps: UpdatePostDialogContentsProps<CreateStandalonePostSchema> =
                    {
                      initialValues: convertPostStubToYupFormat(
                        row,
                        normalizedTimezone
                      ),
                      importId: importId,
                      index: row.csv_index,
                      updateRow,
                    };
                  return pushModal(UpdatePostDialogContents, ownProps);
                }}
              />
              <IconButton
                aria-label={`Delete row ${row.csv_index}`}
                icon={<FiTrash2 />}
                onClick={async () => {
                  setImportSessionResponse(
                    update(importSessionResponse, {
                      posts: {
                        [row.csv_index - 1]: {
                          $set: { ...row, marked_as_deleted: true },
                        },
                      },
                    })
                  );
                  const [success, response] = await deletePendingPost(
                    importSessionResponse.session.import_id,
                    row.csv_index
                  );
                  if (!success) {
                    showApiError(toast, "Failed to delete rows.", response);
                    setImportSessionResponse(
                      update(importSessionResponse, {
                        posts: {
                          [row.csv_index - 1]: {
                            $set: { ...row, marked_as_deleted: false },
                          },
                        },
                      })
                    );
                  }
                }}
              />
            </>
          )}
          {row.marked_as_deleted && (
            <IconButton
              aria-label={`Restore row ${row.csv_index}`}
              icon={<FaTrashRestore />}
            />
          )}
        </ButtonGroup>
      </>
    ),
  };

  const nonDeletedPosts = postData.filter(
    (post) => post.marked_as_deleted === false && !post.marked_as_scheduled
  );

  const validCount = nonDeletedPosts.filter(
    (item) => item.errors === undefined && !item.marked_as_scheduled
  ).length;
  const invalidCount = nonDeletedPosts.length - validCount;
  const allValid = validCount === nonDeletedPosts.length;
  const canSubmit = validCount > 0;
  const postsModifiedCount = nonDeletedPosts.filter(
    (post) => post.edited_after_upload === true
  ).length;

  return (
    <Stack>
      <Box overflowX="auto">
        <RPTable
          columns={columns}
          rows={postData.filter((row) => row.marked_as_deleted === false)}
          keyGetter={(row) => row.id}
          leftFloatColumn={leftFloatingColumn}
          rightFloatColumn={rightFloatingColumn}
        ></RPTable>
      </Box>
      <HStack pt={4} justify={"space-between"}>
        <Stack>
          <Button leftIcon={<FaArrowLeft />} onClick={() => returnHome()}>
            Finish later
          </Button>
        </Stack>
        <Stack direction={{ base: "column", md: "row-reverse" }}>
          <Button
            colorScheme={allValid ? "blue" : "yellow"}
            leftIcon={<FaFileImport />}
            isDisabled={!canSubmit}
            onClick={() =>
              showModal({
                title: `Import ${validCount} posts?`,
                children: (
                  <Stack>
                    <Text>
                      {`${validCount} ${validCount === 1 ? "post" : "posts"}`}{" "}
                      will be scheduled immediately.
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
              })
            }
          >
            {allValid ? "Import Posts" : `Import ${validCount} Valid Posts`}
          </Button>
          <Button
            colorScheme="red"
            leftIcon={<FiTrash2 />}
            onClick={() => {
              if (postsModifiedCount > 0) {
                showModal({
                  title: "Cancel Import Session?",
                  children: (
                    <Stack>
                      <Text>Cancel the current import session?</Text>
                      <Text>
                        {postsModifiedCount}{" "}
                        {postsModifiedCount === 1 ? "post has" : "posts have"}{" "}
                        been modified since the source file "
                        {importSessionResponse.session.from_filename}" was
                        uploaded. Any changes you've made to imported posts will
                        be deleted.
                      </Text>
                      <Text>
                        Alternatively, you can save any changes you've made and
                        return to this screen via the main Bulk Scheduler view
                        later.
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
                    await deleteSession(
                      importSessionResponse.session.import_id
                    );
                    close();
                  },
                });
              } else {
                deleteSession(importSessionResponse.session.import_id);
              }
            }}
          >
            Cancel Import
          </Button>
        </Stack>
      </HStack>
    </Stack>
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
  stub: PostStub,
  timezone: string
): Yup.InferType<CreateStandalonePostSchema> {
  const date = stub.scheduled_date;
  const userLang = navigator.language;
  const display = DateTime.fromISO(date, {
    zone: "UTC",
  }).setZone(timezone, {
    keepLocalTime: true,
  });

  const hour = display.get("hour");
  const minute = display.get("minute");

  const day = display.set({ hour: 0, minute: 0 }).toJSDate();

  return {
    title: stub.contents.title,
    content: stub.contents.content ?? "",
    link: stub.contents.link ?? "",
    imageLink: undefined,
    subreddit: stub.contents.subreddit,
    nsfw: stub.contents.nsfw,
    originalContent: stub.contents.original_content,
    spoilers: stub.contents.spoilers,
    repliesToInbox: stub.contents.send_replies_to_inbox,
    hour,
    minute,
    day,
    type: stub.contents.link !== null ? "link" : "text",
    account: stub.account,
    autodeletionKarmaThreshold: stub.deletion_options?.karma_threshold ?? 10,
    autodeletionIntervalInHours: stub.deletion_options?.interval_in_hours ?? 24,
    postDeletionEnabled: stub.deletion_options !== null,
    postDeletionKarmaThresholdEnabled:
      typeof stub.deletion_options?.karma_threshold === "number",
    addComment: stub.contents.comment !== null,
    comment: stub.contents.comment ?? "",
  };
}
