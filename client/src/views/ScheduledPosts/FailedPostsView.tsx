import React from "react";
import PostTableView from "./PostTableView";
import { BaseView } from "./NewBaseView";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import { HStack, IconButton, Stack, Text } from "@chakra-ui/react";
import { FiHelpCircle } from "react-icons/fi";
import { FailedPostRow } from "../../model/posts";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostPreview } from "./PostPreview";
import { Column } from "../../components/RPTable";
import { generateEndButtons } from "./common";
import { useNavigate } from "react-router-dom";
import { DateTime } from "luxon";
import { setPageTitle } from "../../utils";

export function FailedPostsView() {
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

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
    >
      {(
        rows,
        sortOrder,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => {
        const columns: Column<FailedPostRow>[] = [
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
                        hour12: use12Hour,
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
        ];
        return (
          <PostTableView rows={rows} paginationInfo={paginationInfo}>
            <PostTable
              columns={columns}
              posts={rows}
              alternateContent={
                <AlternativeTableContent
                  errorTitle={"No post history..."}
                  errorMessage={"For the current filters at least."}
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
