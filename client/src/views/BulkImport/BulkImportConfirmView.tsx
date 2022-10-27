import {
  Box,
  Button,
  ButtonGroup,
  Center,
  HStack,
  IconButton,
  Spinner,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import update from "immutability-helper";
import { DateTime } from "luxon";
import React from "react";
import { FaFileImport, FaTrashRestore, FaUndo } from "react-icons/fa";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import {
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

interface Props {
  importId: string;
  returnHome: () => void;
}

export function BulkImportConfirmView(props: Props) {
  const toast = useToast();
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const { showModal, pushModal } = useActionModal();

  const [importSessionResponse, setImportSessionResponse] = React.useState<
    GetImportedPostsResponse | undefined
  >(undefined);

  const postData = importSessionResponse?.posts;

  async function loadPosts() {
    const [success, response] = await getPendingPosts(props.importId);
    if (success) {
      setImportSessionResponse(response);
    } else {
      showApiError(toast, "Failed to load imported posts.", response);
      props.returnHome();
    }
  }

  async function deleteSession(importId: string) {
    setImportSessionResponse(undefined);
    const [success, response] = await deleteImportSession(importId);
    if (!success) {
      showApiError(toast, "Failed to delete import session.", response);
    }
    props.returnHome();
  }

  function transformDate(stub: PostStub) {
    const date = stub.scheduled_date;
    const userLang = navigator.language;
    const display = DateTime.fromISO(date)
      .setLocale(userLang)
      .setZone(timezone)
      .toLocaleString({
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        hour12: use12Hour,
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
        return `${data.contents.send_replies_to_inbox}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.send_replies_to_inbox}`}
          errors={data.errors!.send_replies!}
        />
      ),
    },
    {
      header: "NSFW",
      isValid: (data) => data.errors?.nsfw === undefined,
      transformer: (data) => {
        return `${data.contents.nsfw}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.nsfw}`}
          errors={data.errors!.nsfw!}
        />
      ),
    },
  ];

  if (usingSpoilers) {
    columns.push({
      header: "Spoilers",
      isValid: (data) => data.errors?.spoiler === undefined,
      transformer: (data) => {
        return `${data.contents.spoilers}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.contents.spoilers}`}
          errors={data.errors!.spoiler!}
        />
      ),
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
      isValid: (data) => data.errors?.comment === undefined,
      transformer: (data) => {
        return data.contents.comment ?? "-";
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
        return `${data.deletion_options?.interval_in_hours ?? "-"}`;
      },
      invalidTransformer: (data) => (
        <InvalidFieldComponent
          content={`${data.deletion_options!.interval_in_hours!}`}
          errors={data.errors!.delete_after!}
        />
      ),
    });
    columns.push({
      header: "Delete Threshold",
      isValid: (data) => data.errors?.deletion_threshold === undefined,
      transformer: (data) => {
        return `${data.deletion_options?.karma_threshold ?? "-"}`;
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
      <ButtonGroup>
        {!row.marked_as_deleted && (
          <>
            <IconButton
              aria-label={`Edit row ${row.csv_index}`}
              icon={<FiEdit />}
              onClick={() => {
                const ownProps: UpdatePostDialogContentsProps<CreateStandalonePostSchema> =
                  {
                    initialValues: convertPostStubToYupFormat(row, timezone),
                    importId: props.importId,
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
    ),
  };

  const nonDeletedPosts = postData.filter(
    (post) => post.marked_as_deleted === false
  );

  const validCount = nonDeletedPosts.filter(
    (item) => item.errors === undefined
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
          leftFloatColumn={leftFloatingColumn}
          rightFloatColumn={rightFloatingColumn}
        ></RPTable>
      </Box>
      <HStack pt={4} justify={"space-between"}>
        <Stack>
          <Button leftIcon={<FaUndo />} onClick={() => props.returnHome()}>
            Save and Exit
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
                        {postsModifiedCount === 1 ? "post" : "posts"} have been
                        modified since the source file "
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

function convertPostStubToYupFormat(
  stub: PostStub,
  timezone: string | undefined
): Yup.InferType<CreateStandalonePostSchema> {
  const date = stub.scheduled_date;
  const userLang = navigator.language;
  const display = DateTime.fromISO(date).setLocale(userLang).setZone(timezone);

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
