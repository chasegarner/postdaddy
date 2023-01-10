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
import {
  DateRange,
  getSimpleDateFromString,
  makeIsoStringDateRange,
} from "../../utilities/date";
import {
  createSearchParams,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Paths } from "../../routes";
import { SortOrder } from "./PostTableView";
import { deletePost, getPosts, GetPostsResponse } from "../../api/post";
import { FaFilter } from "react-icons/fa";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { ToggleButton } from "../../components/ToggleButton";
import { useActionModal } from "../../components/ActionDialog";
import { Paginator } from "../../utilities/new-page";
import { ApiErrorType } from "../../api/base";
import { useDatePreferences } from "../../context/UserInfoContext";
import { SwitchViewDropdown } from "./components/SwitchViewDropdown";

export interface PaginationInfo {
  isLoadingNextPage: boolean;
  hasMorePages: boolean;
  loadNextPage?: () => void;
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

interface DateRangeOptions {
  mode: "any" | "past" | "future";
  initialRange: DateRange;
  managed: boolean;
}

// TODO: Add filtering by status on calendar view
interface Props {
  status: LifecycleStatus | undefined;
  paginate: boolean;
  dateRangeOptions: DateRangeOptions | undefined;
  initialSortOrder: SortOrder;
  children?: (
    rows: PostRow[] | undefined,
    sortOrder: SortOrder,
    promptDeleteRow: (row: PostRow) => void,
    updateDateRange: (range: DateRange) => void,
    toggleSortOrder: () => void,
    paginationInfo: PaginationInfo
  ) => React.ReactNode;
}

interface InnerProps extends Props {
  sortOrder: SortOrder;
  setSortOrder: (order: SortOrder) => void;
  selectedAccounts: string[];
  setSelectedAccounts: (accounts: string[]) => void;
  selectedSubreddits: string[];
  setSelectedSubreddits: (subreddits: string[]) => void;
}

export function BaseView(props: Props) {
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedAccounts = searchParams.get("account")?.split(",") ?? [];
  const setSelectedAccounts = (accounts: string[]) => {
    const value = accounts.length === 0 ? undefined : accounts?.join(",");
    setSearchParams(appendSearchParams({ account: value }, searchParams));
  };

  const selectedSubreddits = searchParams.get("subreddit")?.split(",") ?? [];
  const setSelectedSubreddits = (subreddits: string[]) => {
    const value = subreddits.length === 0 ? undefined : subreddits?.join(",");
    setSearchParams(appendSearchParams({ subreddit: value }, searchParams));
  };

  let rawSortOrder = searchParams.get("order");

  if (rawSortOrder !== "ascending" && rawSortOrder !== "descending") {
    rawSortOrder = null;
  }

  const sortOrder = rawSortOrder ?? props.initialSortOrder;
  const setSortOrder = (order: SortOrder | undefined) => {
    setSearchParams(appendSearchParams({ order: order }, searchParams));
  };

  return (
    <_BaseView
      sortOrder={sortOrder}
      setSortOrder={setSortOrder}
      selectedAccounts={selectedAccounts}
      setSelectedAccounts={setSelectedAccounts}
      selectedSubreddits={selectedSubreddits}
      setSelectedSubreddits={setSelectedSubreddits}
      {...props}
    />
  );
}

export function _BaseView(props: InnerProps) {
  const location = useLocation();

  const { showModal } = useActionModal();
  const { timezone } = useDatePreferences();

  const [posts, setPosts] = React.useState<PostRow[] | undefined>();
  const [loadingPosts, setLoadingPosts] = React.useState(false);
  const [hasNext, setHasNext] = React.useState(false);

  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    props.dateRangeOptions?.initialRange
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
            props.paginate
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
      selectedAccounts: props.selectedAccounts,
      selectedSubreddits: props.selectedSubreddits,
      order: props.sortOrder,
      cursor: undefined,
    });
    await loadNext();
  }

  function toggleSortOrder() {
    props.setSortOrder(
      props.sortOrder === "ascending" ? "descending" : "ascending"
    );
  }

  React.useEffect(() => {
    setPosts(undefined);
    resetPaginator();
  }, [
    location,
    dateRange,
    props.selectedSubreddits,
    props.selectedAccounts,
    props.sortOrder,
  ]);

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
            <SwitchViewDropdown />
            {dateRange && props.dateRangeOptions?.managed === false && (
              <DateRangePickerButton
                fromDate={getSimpleDateFromString(dateRange.start)}
                toDate={getSimpleDateFromString(dateRange.end)}
                onRangeChanged={(range) => {
                  setDateRange(
                    makeIsoStringDateRange(range.from, range.to, timezone)
                  );
                }}
              />
            )}
          </HStack>
          <HStack>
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
            accounts={[]}
            selectedAccounts={props.selectedAccounts}
            updateSelectedAccounts={props.setSelectedAccounts}
            subreddits={[]}
            selectedSubreddits={props.selectedSubreddits}
            updateSelectedSubreddits={props.setSelectedSubreddits}
            rows={posts}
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
                props.sortOrder,
                promptDeleteRow,
                dateRange !== undefined ? setDateRange : () => {},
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
  paginate: boolean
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

  if (dateRange) {
    queryArgs["start"] = dateRange["start"];
    queryArgs["end"] = dateRange["end"];
  }

  if (!paginate) {
    queryArgs["all"] = "true";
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
