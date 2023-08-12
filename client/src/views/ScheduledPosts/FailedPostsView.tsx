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
      status="attention"
      initialSortOrder="descending"
      dateRangeOptions={undefined}
      paginate={false}
      hideFilters={true}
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
        return (
          <PostGrid
            posts={rows}
            noContentView={
              <NoPostsView
                title="All Clear 😎"
                message="There are no failed posts to review."
                buttonText="Create post"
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
