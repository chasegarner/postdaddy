import React from "react";
import {
  Box,
  Collapse,
  Container,
  HStack,
  Heading,
  Stack,
  Tab,
  TabList,
  Tabs,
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
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { SortOrder } from "./PostTableView";
import { deletePost } from "../../api/post";
import { FaFilter } from "react-icons/fa";
import { ToggleButton } from "../../components/ToggleButton";
import { useActionModal } from "../../components/ActionDialog";
import { ApiErrorType } from "../../api/base";
import { SwitchViewLabel } from "./components/SwitchViewDropdown";
import { usePostsPaginator } from "./paging";
import { useIsDesktop } from "../../hooks/desktop";
import { SortMenu } from "./components/SortMenu";
import { getRedditAccountFilters } from "../../api/reddit";
import { Paths } from "../../routes";
import { PostGrid } from "../MyContent/components/PostGrid";

export interface PaginationInfo {
  isLoadingNextPage: boolean;
  hasMorePages: boolean;
  loadNextPage: () => void;
}

interface DateRangeOptions {
  mode: "all" | "past" | "future";
  initialRange?: DateRange;
  managed: boolean;
}

// TODO (PD-19): Add filtering by status on calendar view
interface Props {
  status: LifecycleStatus | undefined;
  paginate: boolean;
  dateRangeOptions: DateRangeOptions | undefined;
  initialSortOrder: SortOrder;
  hideFilters?: boolean;
  children?: (
    rows: PostRow[] | undefined,
    sortOrder: SortOrder,
    promptDeleteRow: (row: PostRow, index: number) => void,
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
  fileId: string | undefined;
  setFileId: (fileId: string | undefined) => void;
}

export function BaseView(props: Props) {
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedAccounts = searchParams.get("account")?.split(",") ?? [];
  const setSelectedAccounts = (accounts: string[]) => {
    const value = accounts.length === 0 ? undefined : accounts?.join(",");
    value === undefined
      ? searchParams.delete("account")
      : searchParams.set("account", value);
    setSearchParams(searchParams);
  };

  const selectedSubreddits = searchParams.get("subreddit")?.split(",") ?? [];
  const setSelectedSubreddits = (subreddits: string[]) => {
    const value = subreddits.length === 0 ? undefined : subreddits?.join(",");
    value === undefined
      ? searchParams.delete("subreddit")
      : searchParams.set("subreddit", value);
    setSearchParams(searchParams);
  };

  let rawSortOrder = searchParams.get("order");

  if (rawSortOrder !== "ascending" && rawSortOrder !== "descending") {
    rawSortOrder = null;
  }

  const sortOrder = rawSortOrder ?? props.initialSortOrder;
  const setSortOrder = (order: SortOrder | undefined) => {
    order === undefined
      ? searchParams.delete("order")
      : searchParams.set("order", order);
    setSearchParams(searchParams);
  };

  let rawFileId = searchParams.get("file");

  const fileId = rawFileId ?? undefined;
  const setFileId = (fileId: string | undefined) => {
    fileId === undefined
      ? searchParams.delete("file")
      : searchParams.set("file", fileId);
    setSearchParams(searchParams);
  };

  return (
    <_BaseView
      sortOrder={sortOrder}
      setSortOrder={setSortOrder}
      selectedAccounts={selectedAccounts}
      setSelectedAccounts={setSelectedAccounts}
      selectedSubreddits={selectedSubreddits}
      setSelectedSubreddits={setSelectedSubreddits}
      fileId={fileId}
      setFileId={setFileId}
      {...props}
    />
  );
}

export function _BaseView(props: InnerProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();

  const { showModal } = useActionModal();

  const [loadingPosts, setLoadingPosts] = React.useState(false);

  const pathForTabByIndex = [Paths.ScheduledPosts, Paths.CompletedPosts];

  const pathToTab: Record<string, number> = {
    [Paths.ScheduledPosts]: 0,
    [Paths.CompletedPosts]: 1,
  };

  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    props.dateRangeOptions?.initialRange
  );

  const [filterToolbarOpen, _setFilterToolbarOpen] = React.useState(
    getInitialFilterToolbarState()
  );

  function getInitialFilterToolbarState() {
    const open =
      getFiltersOpen() ||
      props.selectedAccounts.length > 0 ||
      props.selectedSubreddits.length > 0 ||
      props.fileId !== undefined;

    if (open) {
      setFiltersOpen("true");
    }

    return open;
  }

  const setFilterToolbarOpen = (value: boolean) => {
    _setFilterToolbarOpen(value);
    setFiltersOpen(value === true ? "true" : "false");
  };

  const toast = useToast();

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load posts", error);
    return true;
  }

  function makeInitialCursor() {
    return {
      selectedAccounts: props.selectedAccounts,
      selectedSubreddits: props.selectedSubreddits,
      fileId: props.fileId || undefined,
      order: props.sortOrder,
      dateRange: dateRange ?? props.dateRangeOptions?.initialRange,
      cursor: undefined,
      status: props.status,
      paginate: props.paginate,
    };
  }

  const { posts, hasNext, paginator } = usePostsPaginator(
    makeInitialCursor(),
    onError
  );

  const [redditAccountFilters, setRedditAccountFilters] = React.useState<
    string[] | "error" | undefined
  >();

  async function loadAccountFilters() {
    if (props.status === "attention") {
      setRedditAccountFilters([]);
      return;
    }
    const [success, response] = await getRedditAccountFilters(props.status);

    if (success) {
      setRedditAccountFilters(response.accounts);
    } else {
      setRedditAccountFilters("error");
    }
  }

  function toggleSortOrder() {
    props.setSortOrder(
      props.sortOrder === "ascending" ? "descending" : "ascending"
    );
  }

  React.useEffect(() => {
    loadAccountFilters();
  }, [props.status]);

  React.useEffect(() => {
    paginator.reload(makeInitialCursor());
  }, [
    props.status,
    dateRange?.start,
    dateRange?.end,
    props.selectedSubreddits.join(""),
    props.selectedAccounts.join(""),
    props.sortOrder,
    props.fileId,
  ]);

  function promptDeleteRow(row: PostRow, index: number) {
    showModal({
      title: "Delete this post?",
      children: (
        <Text>
          The post titled{" "}
          <Text fontWeight={"semibold"} as="span">
            "{row.content.title}"
          </Text>{" "}
          will be deleted from the queue. This action cannot be undone.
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
              type: NotificationType.Success,
              hasClose: true,
            },
            toast
          );
          close();
          paginator.deleteItem(row);
        } else {
          showApiError(toast, "Failed to delete post.", response);
        }

        setLoading(false);
      },
      actionButtonText: "Delete",
      actionButtonProps: { colorScheme: "red" },
    });
  }

  if (isDesktop) {
    return (
      <Container mt="8" maxW={"8xl"}>
        <HStack align={"center"} justify={"space-between"}>
          <Heading size="sm">My Schedule</Heading>
          <HStack>
            <SortMenu
              size="md"
              sortOrder={props.sortOrder}
              onChangeSortOrder={props.setSortOrder}
            />
            <ToggleButton
              size={"md"}
              initialState={filterToolbarOpen}
              icon={<FaFilter />}
              onOn={() => setFilterToolbarOpen(true)}
              onOff={() => setFilterToolbarOpen(false)}
              aria-label={filterToolbarOpen ? "Hide filters" : "Show filters"}
            >
              Filter
            </ToggleButton>
          </HStack>
        </HStack>
        <Stack>
          <Collapse in={filterToolbarOpen} animateOpacity>
            <FilterToolbar
              accounts={
                redditAccountFilters === "error"
                  ? []
                  : redditAccountFilters ?? []
              }
              selectedAccounts={props.selectedAccounts}
              updateSelectedAccounts={props.setSelectedAccounts}
              selectedSubreddits={props.selectedSubreddits}
              updateSelectedSubreddits={props.setSelectedSubreddits}
              fileId={props.fileId}
              updateFileId={props.setFileId}
              dateRange={dateRange}
              setDateRange={setDateRange}
              dateMode={props.dateRangeOptions?.mode ?? "all"}
              rows={posts}
              lifecycleStatus={props.status}
              buttonSize="sm"
            />
          </Collapse>
        </Stack>
        <Tabs
          mt={6}
          index={pathToTab[location.pathname]}
          onChange={(index) => {
            navigate(
              pathForTabByIndex[index] + location.search ?? Paths.ScheduledPosts
            );
          }}
        >
          <TabList>
            <Tab>Scheduled Posts</Tab>
            <Tab>Published Posts</Tab>
          </TabList>
          <Box as="section" py={4}>
            <Box mx="auto">
              <Box overflowX="auto" pt={5}>
                <PostGrid posts={posts} />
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
                      loadNextPage: paginator.loadNext,
                    }
                  )}
              </Box>
            </Box>
          </Box>
        </Tabs>
      </Container>
    );
  }

  return (
    <>
      <Stack>
        <SwitchViewLabel />
        <HStack px={4} py={2} justify={"space-between"}>
          {props.hideFilters !== true && (
            <HStack>
              <SortMenu
                size="sm"
                sortOrder={props.sortOrder}
                onChangeSortOrder={props.setSortOrder}
              />
              <ToggleButton
                size={"sm"}
                initialState={filterToolbarOpen}
                icon={<FaFilter />}
                onOn={() => setFilterToolbarOpen(true)}
                onOff={() => setFilterToolbarOpen(false)}
                aria-label={filterToolbarOpen ? "Hide filters" : "Show filters"}
              />
            </HStack>
          )}
        </HStack>
        <Collapse in={filterToolbarOpen} animateOpacity>
          <FilterToolbar
            accounts={
              redditAccountFilters === "error" ? [] : redditAccountFilters ?? []
            }
            selectedAccounts={props.selectedAccounts}
            updateSelectedAccounts={props.setSelectedAccounts}
            selectedSubreddits={props.selectedSubreddits}
            updateSelectedSubreddits={props.setSelectedSubreddits}
            fileId={props.fileId}
            updateFileId={props.setFileId}
            dateRange={dateRange}
            setDateRange={setDateRange}
            dateMode={props.dateRangeOptions?.mode ?? "all"}
            rows={posts}
            lifecycleStatus={props.status}
            buttonSize="sm"
          />
        </Collapse>
      </Stack>
      <Box as="section" py={0}>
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
                  loadNextPage: paginator.loadNext,
                }
              )}
          </Box>
        </Box>
      </Box>
    </>
  );
}

function getFiltersOpen() {
  return localStorage.getItem("schedule-filters-open") === "true" ?? false;
}

function setFiltersOpen(value: string) {
  localStorage.setItem("schedule-filters-open", value);
}
