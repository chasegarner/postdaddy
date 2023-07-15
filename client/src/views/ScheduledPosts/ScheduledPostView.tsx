import React from "react";
import { BaseView } from "./NewBaseView";
import { HStack, IconButton } from "@chakra-ui/react";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { setPageTitle } from "../../utils";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";

export function ScheduledPostView() {
  React.useEffect(() => {
    setPageTitle("Scheduled Posts");
  }, []);

  return (
    <BaseView
      status="scheduled"
      dateRangeOptions={{
        mode: "future",
        managed: false,
      }}
      paginate={true}
      initialSortOrder="ascending"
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
        clearAllFilters
      ) => {
        return (
          <PostGrid
            posts={rows}
            noContentView={
              <NoPostsView
                title={filtersEnabled ? "No results" : "No posts"}
                message={
                  filtersEnabled
                    ? "No posts match the selected filters."
                    : "Go schedule some content!"
                }
                buttonText="Create new post"
                secondaryButtonText={
                  filtersEnabled ? "Clear filters" : undefined
                }
                secondaryButtonAction={
                  filtersEnabled ? clearAllFilters : undefined
                }
              />
            }
            generateEndButtons={(post) => {
              return (
                <HStack spacing="1">
                  <IconButton
                    icon={<FiEdit />}
                    variant="ghost"
                    aria-label="Edit post"
                    onClick={() => {
                      editPost(post);
                    }}
                    size={"sm"}
                    fontSize={"1.25rem"}
                  />
                  <IconButton
                    icon={<FiTrash2 />}
                    variant="ghost"
                    aria-label="Delete post"
                    onClick={() => {
                      promptDeleteRow(post);
                    }}
                    size={"sm"}
                    fontSize={"1.25rem"}
                  />
                </HStack>
              );
            }}
          />
        );
      }}
    </BaseView>
  );
}
