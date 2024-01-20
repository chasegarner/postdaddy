import React from "react";
import { BaseView } from "./NewBaseView";
import { HStack, IconButton, Tooltip } from "@chakra-ui/react";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";
import { setPageTitle } from "../../utilities/title";

export function FailedPostsView() {
  React.useEffect(() => {
    setPageTitle("Failed Posts");
  }, []);

  return (
    <BaseView
      dateRangeOptions={undefined}
      hideFilters
      initialSortOrder="descending"
      paginate={false}
      status="attention"
    >
      {(viewProperties) => {
        const {
          posts: rows,
          editPost: editRow,
          promptDeleteRow,
        } = viewProperties;
        return (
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
                message="There are no failed posts to review."
                title="All Clear 😎"
              />
            }
            posts={rows}
          />
        );
      }}
    </BaseView>
  );
}
