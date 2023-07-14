import React from "react";
import { BaseView } from "./NewBaseView";
import { HStack, IconButton } from "@chakra-ui/react";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { setPageTitle } from "../../utils";
import { PostGrid } from "./components/PostGrid";
import { NoScheduledPostsView } from "./components/NoScheduledPostsView";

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
        paginationInfo
      ) => {
        return (
          <PostGrid
            posts={rows}
            noContentView={
              <NoScheduledPostsView
                title="No posts"
                message="For the current filters least..."
                buttonText="Create new post"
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
