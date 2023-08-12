import React from "react";
import { BaseView } from "./NewBaseView";
import { Button, HStack, IconButton, Stack } from "@chakra-ui/react";
import { FiExternalLink } from "react-icons/fi";
import { useApplicationContext } from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { CompletedPostMenu } from "./components/CompletedPostMenu";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";

export function CompletedPostView() {
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  React.useEffect(() => {
    setPageTitle("Published Posts");
  }, []);

  return (
    <BaseView
      status="completed"
      dateRangeOptions={{
        mode: "past",
        managed: false,
      }}
      paginate={true}
      initialSortOrder="descending"
    >
      {(
        rows,
        sortOrder,
        editPost,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo,
        filtersEnabled,
        clearAllFilters,
      ) => {
        React.useEffect(() => {
          if (rows?.length === 0 && paginationInfo.hasMorePages) {
            paginationInfo.loadNextPage();
          }
        }, [rows]);

        return (
          <Stack spacing={8}>
            <PostGrid
              posts={rows}
              generateEndButtons={(post) => {
                if (post.lifecycle !== "completed") {
                  return;
                }
                return (
                  <HStack spacing={1}>
                    <IconButton
                      // isDisabled={row.status.startsWith("deleted")}
                      variant={"ghost"}
                      aria-label="view on Reddit"
                      icon={<FiExternalLink />}
                      onClick={() =>
                        post.link &&
                        window.open(
                          (useOldReddit
                            ? "https://old.reddit.com"
                            : "https://reddit.com") + post.link,
                          "_blank",
                        )
                      }
                      size={"sm"}
                      fontSize={"1.25rem"}
                    />
                    <CompletedPostMenu post={post} updatePost={() => {}} />
                  </HStack>
                );
              }}
              noContentView={
                <NoPostsView
                  title={filtersEnabled ? "No results" : "No posts"}
                  message={
                    filtersEnabled
                      ? "No posts match the selected filters."
                      : "Go schedule some content!"
                  }
                  buttonText="Create post"
                  secondaryButtonText={
                    filtersEnabled ? "Clear filters" : undefined
                  }
                  secondaryButtonAction={
                    filtersEnabled ? clearAllFilters : undefined
                  }
                />
              }
            />
            {paginationInfo.hasMorePages && (
              <Button
                colorScheme="blue"
                isLoading={paginationInfo.isLoadingNextPage}
                loadingText="Loading more..."
                onClick={paginationInfo.loadNextPage}
              >
                Load more
              </Button>
            )}
          </Stack>
        );
      }}
    </BaseView>
  );
}

// function getDeletionDetail(status: PostStatus) {
//   switch (status) {
//     case "deleted":
//       return "Post was deleted via Reddit";
//     case "deleted-by-autodelete":
//       return "Post was deleted via autodeletion";
//     case "deleted-on-app":
//       return "Post was deleted manually through PostDaddy";
//     default:
//       return "";
//   }
// }
