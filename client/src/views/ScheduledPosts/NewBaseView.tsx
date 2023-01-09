import React from "react";
import {
  Box,
  Collapse,
  Divider,
  HStack,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { LifecycleStatus, PostRow } from "../../model/posts";
import { FilterToolbar } from "./NewFilterToolbar";
import { DateRange } from "../../utilities/date";
import {
  createSearchParams,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Paths } from "../../routes";
import { SortOrder } from "./PostTableView";
import { deletePost, getPosts, GetPostsResponse } from "../../api/post";
import { ViewMode } from "../../model/app-context";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../components/RadioButtonGroup";
import { FaFilter, FaListUl, FaRegCalendarAlt } from "react-icons/fa";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { ToggleButton } from "../../components/ToggleButton";
import { useActionModal } from "../../components/ActionDialog";
import { Paginator } from "../../utilities/new-page";
import { ApiErrorType } from "../../api/base";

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
    toggleSortOrder: () => void,
    paginationInfo: PaginationInfo
  ) => React.ReactNode;
}

interface PostCursor {
  order: SortOrder;
  selectedAccounts: string[];
  selectedSubreddits: string[];
  cursor?: string;
}

const initialCursor: PostCursor = {
  selectedAccounts: [],
  selectedSubreddits: [],
  order: "ascending",
};

export function BaseView(props: Props) {
  const location = useLocation();

  const { showModal } = useActionModal();

  const [posts, setPosts] = React.useState<PostRow[] | undefined>();
  const [loadingPosts, setLoadingPosts] = React.useState(false);
  const [hasNext, setHasNext] = React.useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    undefined
  );

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(true);
  const toast = useToast();

  async function requestMaker(
    cursor: PostCursor
  ): Promise<[true, GetPostsResponse] | [false, ApiErrorType]> {
    const [success, response] = await getPosts(
      cursor.cursor
        ? { cursor: cursor.cursor }
        : buildQueryArgs(
            cursor.order,
            props.status,
            cursor.selectedAccounts,
            cursor.selectedSubreddits,
            dateRange,
            props.viewMode
          )
    );
    if (success) {
      return [true, response];
    }
    return [false, response];
  }

  function dataLoader(response: GetPostsResponse) {
    return response.posts;
  }

  function cursorBuilder(
    response: GetPostsResponse,
    lastCursor: PostCursor
  ): PostCursor | false {
    if (response.cursor === null) {
      return false;
    }
    return {
      selectedSubreddits: lastCursor.selectedSubreddits,
      selectedAccounts: lastCursor.selectedAccounts,
      order: lastCursor.order,
      cursor: response.cursor,
    };
  }

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load posts", error);
    return true;
  }

  function onSuccess(
    posts: PostRow[],
    lastCursor: PostCursor,
    hasNext: boolean
  ) {
    setPosts(posts);
    setHasNext(hasNext);
  }

  const [paginator] = React.useState(
    new Paginator(
      {
        requestMaker,
        dataLoader,
        cursorBuilder,
        onError,
        onSuccess,
      },
      initialCursor
    )
  );

  async function loadNext() {
    setLoadingPosts(true);
    await paginator.loadData();
    setLoadingPosts(false);
  }

  async function resetPaginator() {
    paginator.reset({
      selectedAccounts: selectedAccounts ?? [],
      selectedSubreddits: selectedSubreddits ?? [],
      order: sortOrder as SortOrder,
      cursor: undefined,
    });
    await loadNext();
  }

  function toggleSortOrder() {
    setSortOrder(sortOrder === "ascending" ? "descending" : "ascending");
  }

  const selectedAccounts = searchParams.get("account")?.split(",") ?? undefined;
  const updateSelectedAccounts = (accounts: string[] | undefined) => {
    setSearchParams(
      appendSearchParams({ account: accounts?.join(",") }, searchParams)
    );
  };

  const selectedSubreddits =
    searchParams.get("subreddit")?.split(",") ?? undefined;
  const updateSelectedSubreddits = (subreddits: string[] | undefined) => {
    setSearchParams(
      appendSearchParams({ subreddit: subreddits?.join(",") }, searchParams)
    );
  };

  const sortOrder = searchParams.get("order") ?? props.initialSortOrder;
  const setSortOrder = (order: SortOrder | undefined) => {
    setSearchParams(appendSearchParams({ order: order }, searchParams));
  };

  React.useEffect(() => {
    setPosts(undefined);
    resetPaginator();
  }, [location, dateRange, selectedSubreddits, selectedAccounts, sortOrder]);

  const currentLocation = useLocation();
  const past = currentLocation.pathname === Paths.CompletedPosts;

  function promptDeleteRow(row: PostRow) {
    showModal({
      title: "Delete this post?",
      children: (
        <Text>
          {`The post titled "${row.content.title}" will be deleted from the queue. This action cannot be undone.`}
        </Text>
      ),
      action: async (close, setLoading) => {
        setLoading(true);
        const [success, response] = await deletePost(row.id);

        if (success) {
          generateNotification(
            {
              title: "Post Deleted",
              description: "Post deleted successfully.",
              type: NotificationType.Informational,
              hasClose: true,
            },
            toast
          );
          close();
          paginator.reset(initialCursor);
          await resetPaginator();
        } else {
          showApiError(toast, "Failed to delete post.", response);
        }

        setLoading(false);
      },
      actionButtonText: "Delete",
      actionButtonProps: { colorScheme: "red" },
    });
  }

  return (
    <>
      <Stack>
        <HStack mx={6} my={6} justify={"space-between"}>
          <HStack>
            <DateRangePickerButton
              onRangeChanged={(range) => {
                if (
                  range !== undefined &&
                  range.from !== undefined &&
                  range.to !== undefined
                ) {
                  setDateRange({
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
              initialState={filterToolbarOpen}
            >
              Filters
            </ToggleButton>
          </HStack>
        </HStack>
        <Collapse in={filterToolbarOpen} animateOpacity>
          <FilterToolbar
            selectedAccounts={selectedAccounts}
            updateSelectedAccounts={updateSelectedAccounts}
            selectedSubreddits={selectedSubreddits}
            onSubredditsChange={updateSelectedSubreddits}
            onDateRangeChange={setDateRange}
            resetTable={() => resetPaginator()}
            rows={posts}
            onClickRefresh={() => resetPaginator()}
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
                posts,
                sortOrder as SortOrder,
                promptDeleteRow,
                setDateRange,
                toggleSortOrder,
                {
                  isLoadingNextPage: loadingPosts,
                  hasMorePages: hasNext,
                  loadNextPage: loadNext,
                }
              )}
          </Box>
        </Box>
      </Box>
    </>
  );
}

function buildQueryArgs(
  sortOrder: SortOrder,
  status: string | undefined,
  selectedAccounts: string[] | undefined,
  selectedSubreddits: string[] | undefined,
  dateRange: DateRange | undefined,
  viewMode: ViewMode
): Record<string, string | string[]> {
  const queryArgs: Record<string, string | string[]> = {};

  queryArgs["order"] = sortOrder;

  if (status) {
    queryArgs["status"] = status;
  }

  if (selectedAccounts) {
    queryArgs["accounts"] = selectedAccounts;
  }

  if (selectedSubreddits) {
    queryArgs["subreddits"] = selectedSubreddits;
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
