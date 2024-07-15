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
import { confirmPendingPosts } from "../../api/bulk";
import { useActionModal } from "../../components/ActionDialog";
import { RpTable } from "../../components/BaseTable";
import { showErrorNotification } from "../../context/NotificationContext";
import { useDatePreferences } from "../../context/ApplicationStateContext";
import { ValidatedPostStub } from "../../model/posts";
import {
  UpdatePostDialogContents,
  UpdatePostDialogContentsProps,
} from "../CreateView/UpdatePostDialog";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Paths } from "../../routes";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { LoadingView } from "../LoadingView";
import { convertPostStubToYupFormat } from "./schema";
import { usePendingPosts, usePendingPostsSuccess } from "./hooks";
import {
  buildImportTableColumns,
  buildImportTableFloatingLeftColumn,
  buildImportTableFloatingRightColumn,
} from "./import-table";
import { PaginationButtonGroup } from "./components/PaginationButtonGroup";
import { useIsDesktop } from "../../hooks/desktop";
import { setPageTitle } from "../../utilities/title";
import { truncateStringWithEllipsis } from "../../utilities/string";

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

  // eslint-disable-next-line react/jsx-pascal-case -- Prefixed with an underscore as a wrapper class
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
      use24HourTime={use24HourTime}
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
          // TODO: On partial failure, maybe return to BulkImportHome?
          navigate(Paths.ScheduledPosts);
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
      title={truncateStringWithEllipsis(
        pendingPostsManager.session.sourceFilename,
        isDesktop ? 30 : 20,
      )}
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
