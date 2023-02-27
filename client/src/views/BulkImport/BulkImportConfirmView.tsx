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
import { DateTime } from "luxon";
import React from "react";
import {
  CgChevronLeft,
  CgChevronRight,
  CgPushChevronLeft,
  CgPushChevronRight,
} from "react-icons/cg";
import { FaCheck, FaFileImport, FaMinus, FaTrashRestore } from "react-icons/fa";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { confirmPendingPosts } from "../../api/bulk";
import { useActionModal } from "../../components/ActionDialog";
import RPTable, { Column, FloatingColumn } from "../../components/RPTable";
import { showApiError } from "../../context/NotificationContext";
import { useDatePreferences } from "../../context/UserInfoContext";
import { PostStub, ValidatedPostStub } from "../../model/posts";
import {
  UpdatePostDialogContents,
  UpdatePostDialogContentsProps,
} from "../CreateView/UpdatePostDialog";
import { PostPreview } from "../ScheduledPosts/PostPreview";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Paths } from "../../routes";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { LoadingView } from "../LoadingView";
import { setPageTitle } from "../../utils";
import { buildFlair } from "../CreateView/components/FlairSelect";
import { BooleanDisplay } from "./components/BooleanDisplay";
import { TimeInvervalDisplay } from "./components/TimeIntervalDisplay";
import { InvalidFieldDisplay } from "./components/InvalidFieldDisplay";
import { buildContentField, convertPostStubToYupFormat } from "./schema";
import { usePendingPosts, usePendingPostsSuccess } from "./hooks";

export function BulkImportConfirmView() {
  const navigate = useNavigate();
  const [params, _setParams] = useSearchParams();

  const importId = params.get("session");

  function returnHome() {
    navigate(Paths.ImportPosts);
  }

  React.useEffect(() => {
    if (importId === null) {
      returnHome();
    }
  });

  if (importId === null) {
    return null;
  }

  return <_BulkImportConfirmView importId={importId} returnHome={returnHome} />;
}

interface Props {
  importId: string;
  returnHome: () => void;
}

function _BulkImportConfirmView(props: Props) {
  const toast = useToast();

  const { timezone, use24HourTime } = useDatePreferences();

  const { importId, returnHome } = props;
  const normalizedTimezone =
    timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const pendingPostObj = usePendingPosts({
    normalizedTimezone,
    importId,
    onLoadError: (response) => {
      showApiError(toast, "Failed to load imported posts.", response);
      returnHome();
    },
  });

  React.useEffect(() => {
    setPageTitle("Import Posts");
  }, []);

  if (pendingPostObj.status === "loading") {
    return <LoadingView />;
  }

  if (pendingPostObj.status === "error") {
    return <Text>Load failed...</Text>;
  }

  return (
    <InnerView
      pendingPostsManager={pendingPostObj}
      normalizedTimezone={normalizedTimezone}
      use24HourTime={use24HourTime}
      returnHome={() => returnHome()}
    />
  );
}

interface InnerProps {
  normalizedTimezone: string;
  use24HourTime: boolean;
  pendingPostsManager: ReturnType<typeof usePendingPostsSuccess>;
  returnHome: () => void;
}

function InnerView(props: InnerProps) {
  const { pendingPostsManager, normalizedTimezone, use24HourTime, returnHome } =
    props;

  function onEditClick(postStub: ValidatedPostStub) {
    const ownProps: UpdatePostDialogContentsProps<CreateStandalonePostSchema> =
      {
        initialValues: convertPostStubToYupFormat(postStub, normalizedTimezone),
        index: postStub.data.csv_index,
        initialFlair: postStub.display?.flair ?? null,
        updateRow: pendingPostsManager.posts.update,
      };
    return pushModal(UpdatePostDialogContents, ownProps);
  }

  const { showModal, pushModal } = useActionModal();

  const toast = useToast();

  const columns = React.useMemo(
    () => buildColumns(use24HourTime, pendingPostsManager.display),
    [use24HourTime, pendingPostsManager.display]
  );

  const leftFloatingColumn: FloatingColumn<ValidatedPostStub> = {
    header: "#",
    builder: (row) => `${row.data.csv_index}`,
  };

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
                onClick={() => onEditClick(row)}
              />
              <IconButton
                aria-label={`Delete row ${row.data.csv_index}`}
                icon={<FiTrash2 />}
                onClick={async () => {
                  const [success, response] =
                    await pendingPostsManager.posts.delete(row);
                  if (!success) {
                    showApiError(toast, "Failed to delete post", response);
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

  const validCount = pendingPostsManager.posts.stats.valid;
  const canSubmit = validCount > 0;
  const allValid = validCount === pendingPostsManager.posts.pending.count;
  const invalidCount = pendingPostsManager.posts.stats.invalid;
  const postsModifiedCount = pendingPostsManager.posts.stats.modified;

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

  async function showCancelImportDialog(importFilename: string) {
    if (postsModifiedCount > 0) {
      showModal({
        title: "Cancel Import Session?",
        children: (
          <Stack>
            <Text>Cancel the current import session?</Text>
            <Text>
              {postsModifiedCount}{" "}
              {postsModifiedCount === 1 ? "post has" : "posts have"} been
              modified since the source file "{importFilename}" was uploaded.
              Any changes you've made to imported posts will be deleted.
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
          setLoading(true);
          const [success, response] =
            await pendingPostsManager.session.delete();
          if (success) {
            close();
            returnHome();
          } else {
            showApiError(toast, "Could not delete imports", response);
          }
          setLoading(false);
        },
      });
    } else {
      const [success, response] = await pendingPostsManager.session.delete();
      if (success) {
        returnHome();
      } else {
        showApiError(toast, "Could not delete imports", response);
      }
    }
  }

  return (
    <ProcessLayout
      title={pendingPostsManager.session.sourceFilename}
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
            <Heading size="xs">
              Uploaded {pendingPostsManager.posts.stats.uploaded} post(s)
            </Heading>
            <Text>
              You can import all valid posts or make corrections below.
            </Text>
            <HStack pt={4} justify={"space-between"}>
              <Stack direction={{ base: "column", md: "row-reverse" }}>
                <Button
                  colorScheme={allValid ? "blue" : "yellow"}
                  leftIcon={<FaFileImport />}
                  isDisabled={!canSubmit}
                  onClick={async () =>
                    await showConfirmImportDialog(
                      pendingPostsManager.session.id
                    )
                  }
                >
                  {allValid
                    ? "Import Posts"
                    : `Import ${validCount} Valid Posts`}
                </Button>
                <Button
                  colorScheme="red"
                  leftIcon={<FiTrash2 />}
                  onClick={async () =>
                    await showCancelImportDialog(
                      pendingPostsManager.session.sourceFilename
                    )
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
                Showing rows {pendingPostsManager.paging.firstRow}-
                {pendingPostsManager.paging.lastRow} of{" "}
                {pendingPostsManager.posts.pending.count}
              </Text>
              <IconButton
                variant={"ghost"}
                aria-label="First page"
                icon={<CgPushChevronLeft />}
                onClick={() => pendingPostsManager.paging.goToFirstPage()}
                isDisabled={!pendingPostsManager.paging.hasPreviousPage}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Previous page"
                icon={<CgChevronLeft />}
                onClick={() => pendingPostsManager.paging.goToPreviousPage()}
                isDisabled={!pendingPostsManager.paging.hasPreviousPage}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Next page"
                icon={<CgChevronRight />}
                onClick={() => pendingPostsManager.paging.goToNextPage()}
                isDisabled={!pendingPostsManager.paging.hasNextPage}
              />
              <IconButton
                variant={"ghost"}
                aria-label="Last page"
                icon={<CgPushChevronRight />}
                onClick={() => pendingPostsManager.paging.goToLastPage()}
                isDisabled={!pendingPostsManager.paging.hasNextPage}
              />
            </HStack>
          </HStack>
          <Flex flex={1} overflowX="auto" overflowY={"auto"}>
            <RPTable
              columns={columns}
              rows={pendingPostsManager.posts.currentPage.data}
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

function displayDateField(stub: ValidatedPostStub, use24HourTime: boolean) {
  if (stub.display?.loading_time === true) {
    return <Spinner size={"sm"} />;
  }
  return transformDate(stub.data, use24HourTime);
}

function transformDate(stub: PostStub, use24HourTime: boolean) {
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

interface ShowTypes {
  spoilers?: boolean;
  flair?: boolean;
  deletion?: boolean;
  comments?: boolean;
}

function buildColumns(use24HourTime: boolean, show: ShowTypes) {
  const columns: Column<ValidatedPostStub, string[]>[] = [
    {
      header: "Content",
      errors: (stub) =>
        stub.data.errors?.title ||
        stub.data.errors?.text ||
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
              stub.data.errors?.text?.join("; ") ||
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
        <InvalidFieldDisplay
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
        <InvalidFieldDisplay content={stub.data.account} errors={errors} />
      ),
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (stub) => displayDateField(stub, use24HourTime),
      errors: (stub) => stub.data.errors?.scheduled_date,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={displayDateField(stub, use24HourTime)}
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
        <InvalidFieldDisplay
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
        <InvalidFieldDisplay
          content={`${stub.data.content.nsfw}`}
          errors={errors}
        />
      ),
      align: "center",
    },
  ];

  if (show.spoilers) {
    columns.push({
      header: "Spoilers",
      errors: (stub) => stub.data.errors?.spoiler,
      transformer: (stub) => {
        return <BooleanDisplay value={stub.data.content.spoilers} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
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
        <InvalidFieldDisplay
          content={`${stub.data.content.original_content}`}
          errors={errors}
        />
      ),
      align: "center",
    });
  }

  if (show.flair) {
    columns.push({
      header: "Flair",
      errors: (stub) => stub.data.errors?.account,
      transformer: (stub) => {
        return stub.display?.flair
          ? buildFlair(stub.display.flair)
          : stub.data.content.flair;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={stub.data.content.flair}
          errors={errors}
        />
      ),
    });
  }

  if (show.comments) {
    columns.push({
      header: "Comment",
      maxWidth: "sm",
      errors: (stub) => stub.data.errors?.comment,
      transformer: (stub) => {
        return stub.data.content.comments?.[0]?.body ?? <Icon as={FaMinus} />;
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={stub.data.content.comments?.[0]?.body}
          errors={errors}
        />
      ),
    });
  }

  if (show.deletion) {
    columns.push({
      header: "Delete After",
      errors: (stub) => stub.data.errors?.delete_after,
      transformer: (stub) => {
        return (
          <TimeInvervalDisplay
            hours={stub.data.deletion_options?.interval_in_hours}
          />
        );
      },
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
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
        <InvalidFieldDisplay
          content={`${stub.data.deletion_options!.karma_threshold!}`}
          errors={errors}
        />
      ),
    });
  }

  return columns;
}
