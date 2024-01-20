import React from "react";
import { BaseView } from "./NewBaseView";
import { Button, HStack, IconButton, Stack, Tooltip } from "@chakra-ui/react";
import { FiCopy, FiEdit, FiTrash2 } from "react-icons/fi";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";
import { setPageTitle } from "../../utilities/title";

export function ScheduledPostView() {
  React.useEffect(() => {
    setPageTitle("Scheduled Posts");
  }, []);

  return (
    <BaseView
      dateRangeOptions={{
        mode: "future",
        managed: false,
      }}
      initialSortOrder="ascending"
      paginate
      status="scheduled"
    >
      {(viewProperties) => {
        const {
          posts: rows,
          editPost: editRow,
          promptDeleteRow,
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
              generateEndButtons={(post) => (
                <HStack spacing="1">
                  <Tooltip label="Edit post">
                    <IconButton
                      aria-label="Edit post"
                      fontSize="1.25rem"
                      icon={<FiEdit />}
                      onClick={() => {
                        editRow(post);
                      }}
                      size="sm"
                      variant="ghost"
                    />
                  </Tooltip>
                  <Tooltip label="Copy post">
                    <IconButton
                      aria-label="Copy post"
                      fontSize="1.25rem"
                      icon={<FiCopy />}
                      onClick={() => {
                        copyPost(post);
                      }}
                      size="sm"
                      variant="ghost"
                    />
                  </Tooltip>
                  <Tooltip label="Delete post">
                    <IconButton
                      aria-label="Delete post"
                      fontSize="1.25rem"
                      icon={<FiTrash2 />}
                      onClick={() => {
                        promptDeleteRow(post);
                      }}
                      size="sm"
                      variant="ghost"
                    />
                  </Tooltip>
                </HStack>
              )}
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
