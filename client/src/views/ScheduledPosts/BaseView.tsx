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
import { PostData, PostRow } from "../../model/posts";
import { Loadable, stateSpecificGet } from "../../loadable";
import { FilterToolbar } from "./FilterToolbar";
import { DateRange } from "../../utilities/date";
import { useLocation } from "react-router-dom";
import { Paths } from "../../routes";
import { SortOrder } from "./PostTable";

interface Props {
  title: string;
  description: string;
  status: string | undefined;
  viewMode: ViewMode;
  headerContent?: React.ReactNode;
  children?: (
    rows: PostRow[] | undefined,
    sortOrder: SortOrder,
    fn: (row: PostRow) => void,
    updateDateRange: (range: DateRange | undefined) => void,
    changeSortOrder: () => void
  ) => React.ReactNode;
}

export function BaseView(props: Props) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState<
    PostRow | undefined
  >(undefined);
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const toast = useToast();

  const [contents, updateContents] = React.useState<Loadable<PostData>>({
    loading: "uninitalized",
  });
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

  React.useEffect(() => {
    if (contents.loading === "uninitalized") {
      const qArgs = buildQueryArgs(
        sortOrder,
        props.status,
        selectedAccount,
        selectedSubreddit,
        dateRange,
        props.viewMode
      );
      stateSpecificGet("/posts", qArgs, updateContents);
    }
  }, [contents.loading]);
  const rows =
    contents.loading === "complete" && contents.result === "success"
      ? contents.data.posts
      : undefined;

  function promptDeleteRow(row: PostRow) {
    setIsOpen(true);
    setQueuedForDeletion(row);
  }

  function updateDateRange(range: DateRange | undefined) {
    console.log("Start: ", range?.start);
    console.log("End: ", range?.end);
    setDateRange(range);
    updateContents({ loading: "uninitalized" });
  }

  function changeSortOrder() {
    setSortOrder(sortOrder === "descending" ? "ascending" : "descending");
    updateContents({ loading: "uninitalized" });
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
                updateContents({ loading: "uninitalized" });
              }}
              onDateRangeChange={updateDateRange}
              updateContents={updateContents}
              rows={rows}
              onClickRefresh={() => updateContents({ loading: "uninitalized" })}
              showDateRange={props.viewMode !== "calendar"}
              usePastDates={past}
            />
            {props.children &&
              props.children(
                rows,
                sortOrder,
                promptDeleteRow,
                updateDateRange,
                changeSortOrder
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
                    setAwaitingDeletion(false);
                    updateContents({ loading: "uninitalized" });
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
                    alert(error);
                  }
                );
                setQueuedForDeletion(undefined);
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
