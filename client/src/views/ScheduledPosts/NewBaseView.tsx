import React from "react";
import {
  Box,
  Button,
  Collapse,
  Divider,
  Flex,
  HStack,
  Stack,
  useToast,
} from "@chakra-ui/react";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import ConfirmDialog from "../../components/ConfirmDialog";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { runDeleteRequest } from "../../utils";
import { LifecycleStatus, PostRow } from "../../model/posts";
import { FilterToolbar } from "./NewFilterToolbar";
import { DateRange } from "../../utilities/date";
import {
  createSearchParams,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Paths } from "../../routes";
import { PageGetter } from "../../utilities/page";
import { SortOrder } from "./PostTableView";
import { deletePost } from "../../api/post";
import { ViewMode } from "../../model/app-context";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../components/RadioButtonGroup";
import { FaFilter, FaListUl, FaRegCalendarAlt } from "react-icons/fa";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { ToggleButton } from "../../components/ToggleButton";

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
  status: LifecycleStatus | undefined;
  viewMode: ViewMode;
  headerContent?: React.ReactNode;
  initialSortOrder: SortOrder;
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
  const location = useLocation();

  React.useEffect(() => {
    setLoadTrigger("uninitialized");
  }, [location]);

  const [searchParams, setSearchParams] = useSearchParams();

  const [isOpen, setIsOpen] = React.useState(false);
  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState<
    PostRow | undefined
  >(undefined);
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const toast = useToast();
  const userInfo = useUserInfo();

  const [loadTrigger, setLoadTrigger] =
    React.useState<LoadingState>("uninitialized");
  const [pageGetter] = React.useState(
    new PageGetter({
      paginationKeyAccessor: (data) => data.cursor,
      pageDataAccessor: (data) => data.posts,
    })
  );

  const selectedAccount = searchParams.get("account") ?? undefined;
  const updateSelectedAccount = (account: string | undefined) => {
    setSearchParams(appendSearchParams({ account: account }, searchParams));
  };

  const selectedSubreddit = searchParams.get("subreddit") ?? undefined;
  const updateSelectedSubreddit = (subreddit: string | undefined) => {
    setSearchParams(appendSearchParams({ subreddit: subreddit }, searchParams));
  };

  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    undefined
  );

  const sortOrder = searchParams.get("order") ?? props.initialSortOrder;
  const setSortOrder = (order: SortOrder | undefined) => {
    setSearchParams(appendSearchParams({ order: order }, searchParams));
  };

  const currentLocation = useLocation();
  const past = currentLocation.pathname === Paths.CompletedPosts;

  const onRowLoadSuccess = (hasMore: boolean) =>
    setLoadTrigger(hasMore ? "partially_loaded" : "loaded_fully");

  React.useEffect(() => {
    if (loadTrigger === "uninitialized") {
      const qArgs = buildQueryArgs(
        sortOrder as SortOrder,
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
    <>
      <Stack mb={4}>
        <HStack mx={6} my={6} justify={"space-between"}>
          <HStack>
            <DateRangePickerButton
              onRangeChanged={(range) => {
                if (
                  range !== undefined &&
                  range.from !== undefined &&
                  range.to !== undefined
                ) {
                  updateDateRange({
                    start: range.from?.toISOString(),
                    end: range.to?.toISOString(),
                  });
                }
              }}
            />
          </HStack>
          <HStack>
            <RadioButtonGroup>
              <RadioButton leftIcon={<FaListUl />} value="list">
                List
              </RadioButton>
              <RadioButton leftIcon={<FaRegCalendarAlt />} value="list">
                Calendar
              </RadioButton>
            </RadioButtonGroup>
            <ToggleButton
              leftIcon={<FaFilter />}
              onOn={() => setFilterToolbarOpen(true)}
              onOff={() => setFilterToolbarOpen(false)}
            >
              Filters
            </ToggleButton>
          </HStack>
        </HStack>
        <Collapse in={filterToolbarOpen} animateOpacity>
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
        </Collapse>
      </Stack>
      <Divider mb={6} />
      <Box as="section" py="4">
        <Box mx="auto">
          <Box overflowX="auto">
            {props.children &&
              props.children(
                rows,
                sortOrder as SortOrder,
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
              okAction={async () => {
                // TODO: This design is bad.
                if (queuedForDeletion === undefined) {
                  return;
                }
                setAwaitingDeletion(true);
                const [success, response] = await deletePost(
                  queuedForDeletion.id
                );
                if (success) {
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
                  // TODO: Idk why this is here
                  reloadUserInfo(userInfo.dispatch);
                } else {
                  showApiError(toast, "Failed to delete post.", response);
                }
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
    </>
  );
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

function appendSearchParams(obj: any, searchParams: URLSearchParams) {
  const sp = createSearchParams(searchParams);
  Object.entries(obj).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      sp.delete(key);
      value.forEach((v) => sp.append(key, v));
    } else if (value === undefined) {
      sp.delete(key);
    } else {
      sp.set(key, value as any);
    }
  });
  return sp;
}
