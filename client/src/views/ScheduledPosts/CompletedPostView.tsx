import React from "react";
import { BaseView } from "./NewBaseView";
import { Button, HStack, IconButton, Stack, Tooltip } from "@chakra-ui/react";
import { FiCopy, FiExternalLink } from "react-icons/fi";
import { useApplicationContext } from "../../context/UserInfoContext";
import { CompletedPostMenu } from "./components/CompletedPostMenu";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";
import { setPageTitle } from "../../utilities/title";

export function CompletedPostView() {
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  React.useEffect(() => {
    setPageTitle("Published Posts");
  }, []);

  return (
    <BaseView
      dateRangeOptions={{
        mode: "past",
        managed: false,
      }}
      initialSortOrder="descending"
      paginate
      status="completed"
    >
      {(viewProperties) => {
        const {
          posts: rows,
          paginationInfo,
          filtersEnabled,
          clearAllFilters,
          copyPost,
        } = viewProperties;
        React.useEffect(() => {
          if (rows?.length === 0 && paginationInfo.hasMorePages) {
            paginationInfo.loadNextPage();
          }
        }, [rows]);

        return (
          <Stack spacing={8}>
            <PostGrid
              generateEndButtons={(post) => {
                if (post.lifecycle !== "completed") {
                  return;
                }
                return (
                  <HStack spacing={1}>
                    <Tooltip label="Copy post">
                      <IconButton
                        aria-label="Copy post"
                        fontSize="1.25rem"
                        icon={<FiCopy />}
                        onClick={() => copyPost(post)}
                        size="sm"
                        variant="ghost"
                      />
                    </Tooltip>
                    <Tooltip label="View on Reddit">
                      <IconButton
                        // isDisabled={row.status.startsWith("deleted")}
                        aria-label="view on Reddit"
                        fontSize="1.25rem"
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
                        size="sm"
                        variant="ghost"
                      />
                    </Tooltip>
                    <CompletedPostMenu post={post} updatePost={() => {}} />
                  </HStack>
                );
              }}
              noContentView={
                <NoPostsView
                  buttonText="Create post"
                  message={
                    filtersEnabled
                      ? "No posts match the selected filters."
                      : "Go schedule some content!"
                  }
                  secondaryButtonAction={
                    filtersEnabled ? clearAllFilters : undefined
                  }
                  secondaryButtonText={
                    filtersEnabled ? "Clear filters" : undefined
                  }
                  title={filtersEnabled ? "No results" : "No posts"}
                />
              }
              posts={rows}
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
