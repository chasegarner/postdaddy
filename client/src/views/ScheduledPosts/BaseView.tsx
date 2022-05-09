import React from "react";
import { Box, Divider, Flex, Stack, useToast } from "@chakra-ui/react";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { ViewMode } from "../../context/UserInfoContext";
import ConfirmDialog from "../../components/ConfirmDialog";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { runDeleteRequest } from "../../utils";
import { PostRow, PostStatus } from "../../model/posts";
import { FilterToolbar } from "./FilterToolbar";
import { DateRange } from "../../utilities/date";
import { useLocation } from "react-router-dom";
import { Paths } from "../../routes";
import { PageGetter } from "../../utilities/page";
import { SortOrder } from "./PostTableView";

type LoadingState =
  | "uninitialized"
  | "initial_loading"
  | "subsequent_loading"
  | "loaded_fully"
  | "partially_loaded"
  | "initial_failure"
  | "subsequent_failure";

export interface PaginationInfo {
  isLoadingNextPage: boolean;
  hasMorePages: boolean;
  loadNextPage?: () => void;
}

interface Props {
  title: string;
  description: string;
  status: PostStatus | undefined;
  viewMode: ViewMode;
  headerContent?: React.ReactNode;
  children?: (
    rows: PostRow[] | undefined,
    sortOrder: SortOrder,
    promptDeleteRow: (row: PostRow) => void,
    updateDateRange: (range: DateRange | undefined) => void,
    changeSortOrder: () => void,
    paginationInfo: PaginationInfo
  ) => React.ReactNode;
}

export function BaseView(props: Props) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState<
    PostRow | undefined
  >(undefined);
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const toast = useToast();

  const [loadTrigger, setLoadTrigger] =
    React.useState<LoadingState>("uninitialized");
  const [pageGetter] = React.useState(
    new PageGetter({
      paginationKeyAccessor: (data) => data.cursor,
      pageDataAccessor: (data) => data.posts,
    })
  );

  const [selectedAccount, updateSelectedAccount] = React.useState<
    string | undefined
  >(undefined);
  const [selectedSubreddit, updateSelectedSubreddit] = React.useState<
    string | undefined
  >(undefined);
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    undefined
  );
  const [sortOrder, setSortOrder] = React.useState<SortOrder>("ascending");

  const currentLocation = useLocation();
  const past = currentLocation.pathname === Paths.CompletedPosts;

  const onRowLoadSuccess = (hasMore: boolean) =>
    setLoadTrigger(hasMore ? "partially_loaded" : "loaded_fully");

  React.useEffect(() => {
    if (loadTrigger === "uninitialized") {
      const qArgs = buildQueryArgs(
        sortOrder,
        props.status,
        selectedAccount,
        selectedSubreddit,
        dateRange,
        props.viewMode
      );
      setLoadTrigger("initial_loading");
      pageGetter.makeGetRequest("/posts", qArgs, onRowLoadSuccess, () =>
        setLoadTrigger("initial_failure")
      );
    } else if (loadTrigger === "subsequent_loading") {
      pageGetter.makeSubsequentRequest(onRowLoadSuccess, () =>
        setLoadTrigger("subsequent_failure")
      );
    }
  }, [loadTrigger]);
  const rows =
    loadTrigger === "uninitialized" || loadTrigger === "initial_loading"
      ? undefined
      : pageGetter.getRows();

  function promptDeleteRow(row: PostRow) {
    setIsOpen(true);
    setQueuedForDeletion(row);
  }

  function updateDateRange(range: DateRange | undefined) {
    console.log("Start: ", range?.start);
    console.log("End: ", range?.end);
    setDateRange(range);
    setLoadTrigger("uninitialized");
  }

  function changeSortOrder() {
    setSortOrder(sortOrder === "descending" ? "ascending" : "descending");
    setLoadTrigger("uninitialized");
  }

  function loadMoreRows() {
    setLoadTrigger("subsequent_loading");
  }

  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      >
        <HeadingGroup title={props.title} description={props.description} />
        {props.headerContent}
      </Stack>
      <Divider mb={6} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Box overflowX="auto">
            <FilterToolbar
              selectedAccount={selectedAccount}
              updateSelectedAccount={updateSelectedAccount}
              selectedSubreddit={selectedSubreddit}
              onSubredditChange={(newSubreddit) => {
                updateSelectedSubreddit(newSubreddit);
                setLoadTrigger("uninitialized");
              }}
              onDateRangeChange={updateDateRange}
              resetTable={() => setLoadTrigger("uninitialized")}
              rows={rows}
              onClickRefresh={() => setLoadTrigger("uninitialized")}
              showDateRange={props.viewMode !== "calendar"}
              usePastDates={past}
            />
            {props.children &&
              props.children(
                rows,
                sortOrder,
                promptDeleteRow,
                updateDateRange,
                changeSortOrder,
                {
                  isLoadingNextPage: loadTrigger === "subsequent_loading",
                  hasMorePages:
                    loadTrigger === "partially_loaded" ||
                    loadTrigger === "subsequent_loading",
                  loadNextPage:
                    loadTrigger === "partially_loaded" ||
                    loadTrigger === "subsequent_loading"
                      ? loadMoreRows
                      : undefined,
                }
              )}
            <ConfirmDialog
              title="Delete this post?"
              description={`The post titled "${queuedForDeletion?.contents.title}" will be deleted from the queue. This action cannot be undone.`}
              isOpen={isOpen}
              okAction={() => {
                setAwaitingDeletion(true);
                callDelete(
                  "/posts",
                  { id: queuedForDeletion?.id },
                  () => {
                    setIsOpen(false);
                    setQueuedForDeletion(undefined);
                    setAwaitingDeletion(false);
                    setLoadTrigger("uninitialized");
                    generateNotification(
                      {
                        title: "Post Deleted",
                        description: "Post deleted successfully.",
                        type: NotificationType.Informational,
                        hasClose: true,
                      },
                      toast
                    );
                  },
                  (error) => {
                    setIsOpen(false);
                    setAwaitingDeletion(false);
                    setQueuedForDeletion(undefined);
                    alert(error);
                  }
                );
              }}
              cancelAction={() => {
                setIsOpen(false);
                setQueuedForDeletion(undefined);
              }}
              awaiting={awaitingDeletion}
            ></ConfirmDialog>
          </Box>
        </Box>
      </Box>
    </Flex>
  );
}

async function callDelete(
  path: string,
  body: object,
  success: () => void,
  failure: (error: Error | string) => void
) {
  // TODO: The exception-based error handling pattern was removed, but this was never updated.
  try {
    await runDeleteRequest(`https://api.${SERVICE_URL}/v1/reddit${path}`, body);
    success();
  } catch (error) {
    let narrowedError: string | Error;
    if (error instanceof Error) {
      narrowedError = error;
    } else if (typeof error === "string") {
      narrowedError = error;
    } else {
      narrowedError = "An error occurred";
    }
    failure(narrowedError);
  }
}

function buildQueryArgs(
  sortOrder: SortOrder,
  status: string | undefined,
  selectedAccount: string | undefined,
  selectedSubreddit: string | undefined,
  dateRange: DateRange | undefined,
  viewMode: ViewMode
): Record<string, string> {
  const queryArgs: Record<string, string> = {};

  queryArgs["order"] = sortOrder;

  if (status) {
    queryArgs["status"] = status;
  }

  if (selectedAccount) {
    queryArgs["accounts"] = selectedAccount;
  }

  if (selectedSubreddit) {
    queryArgs["subreddits"] = selectedSubreddit;
  }

  if (viewMode === "calendar") {
    queryArgs["all"] = "true";
  }

  if (dateRange) {
    queryArgs["start"] = dateRange["start"];
    queryArgs["end"] = dateRange["end"];
  }

  return queryArgs;
}
