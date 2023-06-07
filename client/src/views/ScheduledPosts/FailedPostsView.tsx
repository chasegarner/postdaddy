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
import { FiHelpCircle } from "react-icons/fi";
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
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => {
        const columns: Column<FailedPostRow>[] = isDesktop
          ? [
              {
                header: "Content",
                accessor: "content",
                transformer: (data: FailedPostRow) => {
                  return (
                    <PostPreview
                      title={data.content.title}
                      contents={data.content.body}
                      showPreview={true}
                      nsfw={data.content.nsfw}
                    />
                  );
                },
              },
              {
                header: "Post Context",
                accessor: "account",
                transformer: (row) => {
                  const date = row.date_scheduled;
                  const userLang = navigator.language;
                  return (
                    <Stack>
                      <Text>{`${row.account} -> r/${row.content.subreddit}`}</Text>
                      <Text>
                        {DateTime.fromISO(date)
                          .setLocale(userLang)
                          .setZone(timezone)
                          .toLocaleString({
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "numeric",
                            minute: "numeric",
                            hour12: !use24HourTime,
                          })}
                      </Text>
                    </Stack>
                  );
                },
              },
              {
                header: "Reason",
                transformer: (row) => {
                  return (
                    <HStack alignItems={"center"}>
                      <Text>{row.failure_reason}</Text>
                      <IconButton
                        variant={"ghost"}
                        aria-label="help with this error"
                        icon={<FiHelpCircle />}
                      />
                    </HStack>
                  );
                },
              },
              {
                header: "",
                transformer: (postData, index) => {
                  return generateEndButtons(
                    (row) =>
                      navigate(`/posts/edit/${row["id"]}`, { replace: false }),
                    promptDeleteRow,
                    postData,
                    index
                  );
                },
              },
            ]
          : [
              {
                header: "",
                transformer: (data, index) => {
                  return (
                    <HStack justify={"space-between"}>
                      <PostPreview
                        title={data.content.title}
                        contents={data.content.body}
                        showPreview={true}
                        nsfw={data.content.nsfw}
                        subreddit={data.content.subreddit}
                        accountName={data.account}
                        additionalText={`Error: ${data.failure_reason}`}
                      />
                      <Menu placement="bottom-end">
                        <MenuButton
                          as={IconButton}
                          icon={<FaEllipsisH />}
                          variant={"ghost"}
                        ></MenuButton>
                        <Portal>
                          <MenuList>
                            <MenuItem
                              onClick={() =>
                                navigate(`/posts/edit/${data["id"]}`, {
                                  replace: false,
                                })
                              }
                            >
                              Edit Post...
                            </MenuItem>
                            <MenuItem
                              onClick={() => promptDeleteRow(data, index)}
                            >
                              Delete Post...
                            </MenuItem>
                          </MenuList>
                        </Portal>
                      </Menu>
                    </HStack>
                  );
                },
              },
            ];
        return (
          <PostTableView rows={rows} paginationInfo={paginationInfo}>
            <PostTable
              columns={columns}
              posts={rows}
              alternateContent={
                <AlternativeTableContent
                  errorTitle={"All Clear! 😎"}
                  errorMessage={"There are no failed posts to review."}
                  errorButtonText={"Create new post..."}
                />
              }
            ></PostTable>
          </PostTableView>
        );
      }}
    </BaseView>
  );
}
