import React from "react";
import PostTableView from "./PostTableView";
import { BaseView } from "./NewBaseView";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import {
  HStack,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  Stack,
  Text,
} from "@chakra-ui/react";
import { FiEdit, FiHelpCircle, FiTrash2 } from "react-icons/fi";
import { FailedPostRow } from "../../model/posts";
import { useDatePreferences } from "../../context/UserInfoContext";
import { PostPreview } from "./PostPreview";
import { Column } from "../../components/RPTable";
import { generateEndButtons } from "./common";
import { useNavigate } from "react-router-dom";
import { DateTime } from "luxon";
import { setPageTitle } from "../../utils";
import { useIsDesktop } from "../../hooks/desktop";
import { FaEllipsisH } from "react-icons/fa";
import { PostGrid } from "./components/PostGrid";
import { NoPostsView } from "./components/NoPostsView";

export function FailedPostsView() {
  const isDesktop = useIsDesktop();
  const { timezone, use24HourTime } = useDatePreferences();
  const navigate = useNavigate();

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
      ) => (
        <PostGrid
          generateEndButtons={(post) => (
            <HStack spacing="1">
              <IconButton
                aria-label="Edit post"
                fontSize="1.25rem"
                icon={<FiEdit />}
                onClick={() => {
                  editPost(post);
                }}
                size="sm"
                variant="ghost"
              />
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
      )}
    </BaseView>
  );
}
