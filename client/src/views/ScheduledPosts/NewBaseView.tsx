import React from "react";
import {
  Badge,
  Box,
  Button,
  Collapse,
  Container,
  HStack,
  Heading,
  Tab,
  TabList,
  TabProps,
  Tabs,
  Text,
  useColorModeValue,
  useMultiStyleConfig,
  useTab,
  useToast,
} from "@chakra-ui/react";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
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
import { GeneralApiErrorType } from "../../api/base";
import { SwitchViewLabel } from "./components/SwitchViewDropdown";
import { usePostsPaginator } from "./paging";
import { useIsDesktop } from "../../hooks/desktop";
import { SortMenu } from "./components/SortMenu";
import { getRedditAccountFilters } from "../../api/reddit";
import { Paths } from "../../routes";
import {
  reloadRedditPostContext,
  useApplicationContext,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "../../query";
import { sleep } from "../../utilities/async";
import { PostCountUpgradeBanner } from "../../components/marketing/PostCountUpgradeBanner";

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
  children?: (viewProperties: {
    posts: PostRow[] | undefined;
    editPost: (post: PostRow) => void;
    copyPost: (row: PostRow) => void;
    promptDeleteRow: (row: PostRow) => void;
    sortOrder: SortOrder;
    toggleSortOrder: () => void;
    updateDateRange: (range: DateRange) => void;
    filtersEnabled: boolean;
    clearAllFilters: () => void;
    paginationInfo: PaginationInfo;
  }) => React.ReactNode;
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
  const location = useLocation();

  React.useEffect(() => {
    if (location.pathname === Paths.FailedPosts && location.search !== "") {
      setSearchParams(undefined);
    }
  }, [location]);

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

  const rawFileId = searchParams.get("file");

  const fileId = rawFileId ?? undefined;
  const setFileId = (fileId: string | undefined) => {
    fileId === undefined
      ? searchParams.delete("file")
      : searchParams.set("file", fileId);
    setSearchParams(searchParams);
  };

  // Don't render the child view until query params are removed from the failed posts view
  if (location.pathname === Paths.FailedPosts && location.search !== "") {
    return null;
  }

  return (
    // eslint-disable-next-line react/jsx-pascal-case -- Prefixed with an underscore as a wrapper class
    <_BaseView
      fileId={fileId}
      selectedAccounts={selectedAccounts}
      selectedSubreddits={selectedSubreddits}
      setFileId={setFileId}
      setSelectedAccounts={setSelectedAccounts}
      setSelectedSubreddits={setSelectedSubreddits}
      setSortOrder={setSortOrder}
      sortOrder={sortOrder}
      {...props}
    />
  );
}

export function _BaseView(props: InnerProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const appContext = useApplicationContext();
  const contextDispatch = useContextDispatch();

  const { showModal } = useActionModal();

  const pathForTabByIndex = [
    Paths.ScheduledPosts,
    Paths.CompletedPosts,
    Paths.FailedPosts,
  ];

  const pathToTab: Record<string, number> = {
    [Paths.ScheduledPosts]: 0,
    [Paths.CompletedPosts]: 1,
    [Paths.FailedPosts]: 2,
  };

  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(
    props.dateRangeOptions?.initialRange,
  );

  const filtersEnabled = !(
    props.selectedSubreddits.length === 0 &&
    props.selectedAccounts.length === 0 &&
    dateRange === undefined &&
    props.fileId === undefined
  );

  const [filterToolbarOpen, _setFilterToolbarOpen] = React.useState(
    getInitialFilterToolbarState(),
  );

  function clearAllFilters() {
    props.setFileId(undefined);
    props.setSelectedAccounts([]);
    props.setSelectedSubreddits([]);
    props.setFileId(undefined);
    setDateRange(undefined);
  }

  function getInitialFilterToolbarState() {
    const open = getFiltersOpen() || filtersEnabled;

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
  const queryClient = useQueryClient();

  function onError(error: GeneralApiErrorType) {
    showErrorNotification(toast, "Failed to load posts", error);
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

  const { posts, hasNext, paginator, isLoading } = usePostsPaginator(
    makeInitialCursor(),
    onError,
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
      props.sortOrder === "ascending" ? "descending" : "ascending",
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

  React.useEffect(() => {
    // Never return to the "Published Posts" view after creating or editing a new post.
    if (location.pathname === Paths.CompletedPosts) {
      clearLastView();
    } else {
      setLastView(location.pathname);
    }
    if (location.pathname === Paths.FailedPosts) {
      setFilterToolbarOpen(false);
    }
  }, [location]);

  React.useEffect(() => {
    reloadPostContext();
  }, []);

  function editPost(row: PostRow) {
    navigate(`/posts/edit/${row["id"]}`, { replace: false });
  }

  function copyPost(row: PostRow) {
    navigate(`/posts/create/?copy=${row["id"]}`, { replace: false });
  }

  function reloadPostContext() {
    reloadRedditPostContext(contextDispatch);
  }

  function promptDeleteRow(row: PostRow) {
    showModal({
      title: "Delete this post?",
      children: (
        <Text>
          The post titled{" "}
          <Text as="span" fontWeight="semibold">
            &quot;{row.content.title}&quot;
          </Text>{" "}
          will be deleted from the queue. This action cannot be undone.
        </Text>
      ),
      action: async (close, setLoading) => {
        setLoading(true);
        const [success, response] = await deletePost(row.id);

        if (success) {
          showNotification(
            {
              title: "Post Deleted",
              description: (
                <Text>
                  The post "
                  <Text as="span" fontWeight={"semibold"}>
                    {row.content.title}
                  </Text>
                  " was deleted successfully.
                </Text>
              ),
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
            {
              reference: {
                id: "queue-post-deleted",
                mode: "update",
              },
            },
          );
          close();
          paginator.deleteItem(row);
          await sleep(4_000);
          queryClient.invalidateQueries([Query.QueueSubredditFilters]);
          reloadPostContext();
        } else {
          showErrorNotification(toast, "Failed to delete post.", response);
        }

        setLoading(false);
      },
      actionButtonText: "Delete",
      actionButtonProps: { colorScheme: "red" },
    });
  }

  const innerView =
    props.children &&
    props.children({
      posts,
      editPost,
      copyPost,
      promptDeleteRow,
      updateDateRange: dateRange === undefined ? () => {} : setDateRange,
      sortOrder: props.sortOrder,
      toggleSortOrder,
      filtersEnabled,
      clearAllFilters,
      paginationInfo: {
        isLoadingNextPage: isLoading,
        hasMorePages: hasNext,
        loadNextPage: paginator.loadNext,
      },
    });

  return (
    <Container
      maxW={isDesktop ? "7xl" : undefined}
      my={isDesktop ? 8 : 6}
      px={isDesktop ? 16 : undefined}
      width={isDesktop ? undefined : "100%"}
    >
      <PostCountUpgradeBanner />
      <HStack align="baseline" justify="space-between">
        {isDesktop && <Heading size="sm">My Schedule</Heading>}
        {!isDesktop && <SwitchViewLabel />}
        {props.hideFilters !== true && (
          <HStack>
            <SortMenu
              onChangeSortOrder={props.setSortOrder}
              size="md"
              sortOrder={props.sortOrder}
            />
            <ToggleButton
              aria-label={filterToolbarOpen ? "Hide filters" : "Show filters"}
              icon={<FaFilter />}
              initialState={filterToolbarOpen}
              onOff={() => setFilterToolbarOpen(false)}
              onOn={() => setFilterToolbarOpen(true)}
              size="md"
            >
              {isDesktop ? "Filter" : undefined}
            </ToggleButton>
            {/* <OtherOptionsMenu /> */}
          </HStack>
        )}
      </HStack>
      <Collapse animateOpacity in={filterToolbarOpen}>
        <FilterToolbar
          accounts={
            redditAccountFilters === "error" ? [] : redditAccountFilters ?? []
          }
          buttonSize="sm"
          clearAllFilters={clearAllFilters}
          dateMode={props.dateRangeOptions?.mode ?? "all"}
          dateRange={dateRange}
          fileId={props.fileId}
          filtersEnabled={filtersEnabled}
          lifecycleStatus={props.status}
          rows={posts}
          selectedAccounts={props.selectedAccounts}
          selectedSubreddits={props.selectedSubreddits}
          setDateRange={setDateRange}
          updateFileId={props.setFileId}
          updateSelectedAccounts={props.setSelectedAccounts}
          updateSelectedSubreddits={props.setSelectedSubreddits}
        />
      </Collapse>
      {isDesktop && (
        <Tabs
          index={pathToTab[location.pathname]}
          mt={6}
          onChange={(index) => {
            const newLocation = pathForTabByIndex[index];
            navigate(newLocation + location.search ?? Paths.ScheduledPosts);
          }}
        >
          <TabList>
            <Tab>Scheduled Posts</Tab>
            <Tab>Published Posts</Tab>
            <FailedPostsTab>Failed Posts</FailedPostsTab>
          </TabList>
        </Tabs>
      )}
      <Box as="section" mt="8">
        {innerView}
      </Box>
    </Container>
  );
}

function getFiltersOpen() {
  return localStorage.getItem("schedule-filters-open") === "true" ?? false;
}

function setFiltersOpen(value: string) {
  localStorage.setItem("schedule-filters-open", value);
}

const FailedPostsTab = React.forwardRef((props: TabProps, ref: any) => {
  const appContext = useApplicationContext();
  const tabProps = useTab({ ...props, ref });
  const styles = useMultiStyleConfig("Tabs", tabProps);
  const badgeColor = useColorModeValue("red.500", "red.600");

  const failedPostCount = appContext.context.reddit.post_stats.failed;

  return (
    <Button __css={styles["tab"]} {...tabProps}>
      {tabProps.children}
      {failedPostCount > 0 && (
        <Badge
          as="span"
          bg={badgeColor}
          colorScheme="red"
          ml="2"
          px="2"
          size="xs"
          variant="solid"
        >
          {failedPostCount}
        </Badge>
      )}
    </Button>
  );
});
FailedPostsTab.displayName = "FailedPostsTab";

function setLastView(value: string) {
  localStorage.setItem("schedule-last-view", value);
}

function clearLastView() {
  localStorage.removeItem("schedule-last-view");
}
