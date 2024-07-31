import {
  Button,
  Container,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
  Tooltip,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaFileImport } from "react-icons/fa";
import { FiTrash2 } from "react-icons/fi";
<<<<<<< Updated upstream
import { confirmPendingPosts } from "@/api/bulk";
import { useActionModal } from "@/components/ActionDialog";
import { RpTable } from "@/components/BaseTable";
import { showErrorNotification } from "@/context/NotificationContext";
import { useDatePreferences } from "@/context/ApplicationStateContext";
import { ValidatedPostStub } from "@/model/posts";
=======
import { confirmPendingPosts } from "../../api/bulk";
import { useActionModal } from "../../components/ActionDialog";
import { RpTable } from "../../components/BaseTable";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { useDatePreferences } from "../../context/UserInfoContext";
import { ValidatedPostStub } from "../../model/posts";
>>>>>>> Stashed changes
import {
  UpdatePostDialogContents,
  UpdatePostDialogContentsProps,
} from "@/views/CreateView/UpdatePostDialog";
import { CreateStandalonePostSchema } from "@/model/standalone";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Paths } from "@/routes";
import { ProcessLayout } from "@/layout/ProcessLayout";
import { LoadingView } from "@/views/LoadingView";
import { convertPostStubToYupFormat } from "./schema";
import { usePendingPosts, usePendingPostsSuccess } from "./hooks";
import {
  buildImportTableColumns,
  buildImportTableFloatingLeftColumn,
  buildImportTableFloatingRightColumn,
} from "./import-table";
import { PaginationButtonGroup } from "./components/PaginationButtonGroup";
import { useIsDesktop } from "@/hooks/desktop";
import { setPageTitle } from "@/utilities/title";
import { truncateStringWithEllipsis } from "@/utilities/string";

export function BulkImportConfirmView() {
  const navigate = useNavigate();
  const [params, _setParams] = useSearchParams();

  const importId = params.get("session");

  function returnHome() {
    navigate(Paths.ImportPosts);
  }

  function goToQueue() {
    navigate(Paths.ScheduledPosts);
  }

  React.useEffect(() => {
    if (importId === null) {
      returnHome();
    }
  });

  if (importId === null) {
    return null;
  }

  // eslint-disable-next-line react/jsx-pascal-case -- Prefixed with an underscore as a wrapper class
  return (
    <_BulkImportConfirmView
      importId={importId}
      returnHome={returnHome}
      goToQueue={goToQueue}
    />
  );
}

interface Props {
  importId: string;
  returnHome: () => void;
  goToQueue: () => void;
}

function _BulkImportConfirmView(props: Props) {
  const toast = useToast();

  const { timezone, use24HourTime } = useDatePreferences();

  const { importId, returnHome, goToQueue } = props;
  const normalizedTimezone =
    timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const pendingPostObj = usePendingPosts({
    normalizedTimezone,
    importId,
    onLoadError: (response) => {
      showErrorNotification(toast, "Failed to load imported posts.", response);
      returnHome();
    },
    onBestTimesLoadError: (response) => {
      showErrorNotification(toast, "Failed to load best times.", response);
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
      normalizedTimezone={normalizedTimezone}
      pendingPostsManager={pendingPostObj}
      returnHome={() => returnHome()}
      goToQueue={() => goToQueue()}
      use24HourTime={use24HourTime}
    />
  );
}

interface InnerProps {
  normalizedTimezone: string;
  use24HourTime: boolean;
  pendingPostsManager: ReturnType<typeof usePendingPostsSuccess>;
  returnHome: () => void;
  goToQueue: () => void;
}

function InnerView(props: InnerProps) {
  const {
    pendingPostsManager,
    normalizedTimezone,
    use24HourTime,
    returnHome,
    goToQueue,
  } = props;

  const isDesktop = useIsDesktop();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (pendingPostsManager.posts.pending.count === 0) {
      deleteSession();
    }
  }, [pendingPostsManager.posts.pending.count]);

  async function deleteSession() {
    const response = await pendingPostsManager.session.delete();
    if (response[0]) {
      returnHome();
    } else {
      showErrorNotification(toast, "Could not delete imports", response[1]);
    }
    return response;
  }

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

  async function deletePost(row: ValidatedPostStub) {
    const [success, response] = await pendingPostsManager.posts.delete(row);
    if (!success) {
      showErrorNotification(toast, "Failed to delete post", response);
    }
  }

  function onDeleteClick(postStub: ValidatedPostStub) {
    deletePost(postStub);
  }

  const { showModal, pushModal } = useActionModal();

  const toast = useToast();

  const columns = React.useMemo(
    () => buildImportTableColumns(use24HourTime, pendingPostsManager.display),
    [use24HourTime, pendingPostsManager.display],
  );

  const validCount = pendingPostsManager.posts.stats.valid;
  const allValid = validCount === pendingPostsManager.posts.pending.count;
  const invalidCount = pendingPostsManager.posts.stats.invalid;
  const postsModifiedCount = pendingPostsManager.posts.stats.modified;

  const sessionName = truncateStringWithEllipsis(
    pendingPostsManager.session.sourceFilename,
    isDesktop ? 30 : 20,
  );

  function showConfirmImportDialog(importId: string) {
    return showModal({
      title: `Import ${validCount} post${validCount === 1 ? "" : "s"}?`,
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
              errors and will be ignored. You can return to this screen and
              correct the errors later.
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
      cancelButtonText: "Keep Editing",
      action: async (close, setLoading) => {
        setLoading(true);
        const [success, response] = await confirmPendingPosts(
          importId,
          normalizedTimezone,
        );
        if (success) {
<<<<<<< Updated upstream
          // TODO: On partial failure, maybe return to BulkImportHome?
          navigate(Paths.ScheduledPosts);
=======
          if (response.errors !== undefined) {
            const errorMap = convertRecordToMap(response.errors);
            const failedCount = errorMap.size;
            generateNotification(
              {
                title:
                  response.succeeded > 0
                    ? "Import Partially Succeeded"
                    : "Import Failed",
                description: `${failedCount} post${
                  failedCount === 1 ? " was" : "s were"
                } not imported. Correct any errors in the "${sessionName}" session, then try again.`,
                type: NotificationType.Warning,
                hasClose: true,
                actionButtonTitle: "Review Errors",
              },
              toast,
              false,
            );
            returnHome();
          } else {
            const imported = response.succeeded;
            generateNotification(
              {
                title: "Posts Imported",
                description: `${imported} post${
                  imported === 1 ? " was" : "s were"
                } imported successfully.`,
                type: NotificationType.Success,
                hasClose: true,
              },
              toast,
            );
            goToQueue();
          }
>>>>>>> Stashed changes
        } else {
          showErrorNotification(toast, "Failed to schedule posts.", response);
        }
        close();
      },
    });
  }

  async function showCancelImportDialog(importFilename: string) {
    if (postsModifiedCount > 0) {
      showModal({
        title: "Delete Import Session",
        children: (
          <Stack>
            <Text>Cancel the current import session?</Text>
            <Text>
              {postsModifiedCount}{" "}
              {postsModifiedCount === 1 ? "post has" : "posts have"} been
              modified since the original file <b>{importFilename}</b> was
              uploaded. Any changes you&apos;ve made to pending posts in the
              editor will be lost.
            </Text>
            {/* <Text>
              Alternatively, you can save any changes you've made and return to
              this screen via the main Import Posts view later.
            </Text> */}
          </Stack>
        ),
        actionButtonText: isDesktop
          ? "Delete Pending Imports"
          : "Delete Session",
        actionButtonProps: {
          colorScheme: "red",
          leftIcon: <FiTrash2 />,
        },
        cancelButtonText: "Continue Editing",
        action: async (close, setLoading) => {
          setLoading(true);
          const [success] = await deleteSession();
          if (success) {
            close();
          }
          setLoading(false);
        },
      });
    } else {
      await deleteSession();
    }
  }

  const hasValidPosts = validCount > 0;
  const hasPostsWithBestTimesLoading =
    pendingPostsManager.posts.stats.bestTimesLoading > 0;

  return (
    <ProcessLayout
      backButtonAction={returnHome}
      backButtonText="Finish later"
      title={sessionName}
    >
      <Stack
        flex="1 1 auto"
        justify="space-between"
        minH="0"
        spacing={isDesktop ? "20" : "6"}
      >
        <Container flex={0} mt={isDesktop ? 8 : 0}>
          <Stack align="center">
            <Heading size="xs">
              Uploaded {pendingPostsManager.posts.pending.count} post
              {pendingPostsManager.posts.pending.count === 1 ? "" : "s"}
              {invalidCount > 0 ? `, ${validCount} valid` : ""}
            </Heading>
            <Text textAlign="center">
              You can import all valid posts or make{" "}
              {invalidCount > 0 ? "corrections" : "changes"} below.
            </Text>
            <HStack justify="space-between" pt={4}>
              <Stack direction="row-reverse">
                <Tooltip
                  isDisabled={!hasPostsWithBestTimesLoading}
                  label="Can't submit until best times for all posts are loaded."
                >
                  <span>
                    <Button
                      colorScheme={allValid ? "blue" : "yellow"}
                      isDisabled={
                        !hasValidPosts || hasPostsWithBestTimesLoading
                      }
                      leftIcon={<FaFileImport />}
                      onClick={async () =>
                        await showConfirmImportDialog(
                          pendingPostsManager.session.id,
                        )
                      }
                      size={isDesktop ? "md" : "sm"}
                    >
                      {allValid
                        ? "Import Posts"
                        : `Import ${validCount} Valid Posts`}
                    </Button>
                  </span>
                </Tooltip>
                <Button
                  colorScheme="red"
                  leftIcon={<FiTrash2 />}
                  onClick={async () =>
                    await showCancelImportDialog(
                      pendingPostsManager.session.sourceFilename,
                    )
                  }
                  size={isDesktop ? "md" : "sm"}
                >
                  Cancel Import
                </Button>
              </Stack>
            </HStack>
          </Stack>
        </Container>
        <Stack flex={1} minH="0" spacing={0}>
          <HStack
            flex={0}
            justify={isDesktop ? "flex-end" : "space-between"}
            mx={6}
          >
            <Text color="gray.500" fontSize="sm" mr={4} userSelect="none">
              {isDesktop ? "Showing rows" : "Rows"}{" "}
              {pendingPostsManager.paging.firstRow}-
              {pendingPostsManager.paging.lastRow} of{" "}
              {pendingPostsManager.posts.pending.count}
            </Text>
            <PaginationButtonGroup
              firstPageAction={() => pendingPostsManager.paging.goToFirstPage()}
              firstPageEnabled={pendingPostsManager.paging.hasPreviousPage}
              lastPageAction={() => pendingPostsManager.paging.goToLastPage()}
              lastPageEnabled={pendingPostsManager.paging.hasNextPage}
              nextPageAction={() => pendingPostsManager.paging.goToNextPage()}
              nextPageEnabled={pendingPostsManager.paging.hasNextPage}
              previousPageAction={() =>
                pendingPostsManager.paging.goToPreviousPage()
              }
              previousPageEnabled={pendingPostsManager.paging.hasPreviousPage}
            />
          </HStack>
          <Flex flex={1} overflowX="auto" overflowY="auto">
            <RpTable
              columns={columns}
              keyGetter={(row) => row.data.id}
              leftFloatColumn={buildImportTableFloatingLeftColumn()}
              rightFloatColumn={buildImportTableFloatingRightColumn(
                onEditClick,
                onDeleteClick,
              )}
              rows={pendingPostsManager.posts.currentPage.data}
              stickyHeaders
            />
          </Flex>
        </Stack>
      </Stack>
    </ProcessLayout>
  );
}

function convertRecordToMap<K extends string | number, V>(
  obj: Record<K, V>,
): Map<K, V> {
  const map = new Map<K, V>();
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      map.set(key as K, obj[key]);
    }
  }
  return map;
}
