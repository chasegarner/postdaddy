import React from "react";
import PostTableView from "./PostTableView";
import { BaseView } from "./NewBaseView";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import { HStack, IconButton, Tooltip } from "@chakra-ui/react";
import { FiArrowDown, FiArrowUp, FiExternalLink } from "react-icons/fi";
import { PostRow, PostStatus } from "../../model/posts";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostPreview } from "./PostPreview";
import { Column } from "../../components/RPTable";
import { DateTime } from "luxon";

export function CompletedPostView() {
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const useOldReddit =
    userInfo.state.userInfo.settings?.link_to_old_reddit ?? false;

  return (
    <BaseView
      title="Completed Posts"
      description="See completed posts and their statistics."
      status="completed"
      viewMode="list"
      initialSortOrder="descending"
    >
      {(
        rows,
        sortOrder,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => {
        const columns: Column<PostRow>[] = [
          {
            header: "Content",
            accessor: "content",
            transformer: (data: PostRow) => {
              return (
                <PostPreview
                  title={data.contents.title}
                  link={data.contents.link}
                  excerpt={data.contents.content}
                  showPreview={true}
                  nsfw={data.contents.nsfw}
                />
              );
            },
          },
          {
            header: "Account",
            accessor: "account",
          },
          {
            header: "Subreddit",
            transformer: (row) => {
              return `r/${row.contents.subreddit}`;
            },
          },
          {
            header: (
              <HStack>
                <div>Posted Date</div>
                {sortOrder !== undefined && (
                  <IconButton
                    onClick={changeSortOrder}
                    size={"xs"}
                    aria-label="change date sort"
                    icon={
                      sortOrder === "descending" ? (
                        <FiArrowDown />
                      ) : (
                        <FiArrowUp />
                      )
                    }
                    variant={"ghost"}
                  />
                )}
              </HStack>
            ),
            accessor: "posted_date",
            transformer: (row: PostRow) => {
              const date = row.posted_date;
              const userLang = navigator.language;
              if (date === null) {
                return "";
              }
              return DateTime.fromISO(date)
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
                });
            },
          },
          {
            header: "",
            transformer: (row) => {
              return (
                // <Tooltip
                //   hasArrow
                //   label={getDeletionDetail(row.status)}
                //   isDisabled={!row.status.startsWith("deleted")}
                //   shouldWrapChildren
                // >
                <IconButton
                  // isDisabled={row.status.startsWith("deleted")}
                  variant={"ghost"}
                  aria-label="view on Reddit"
                  icon={<FiExternalLink />}
                  onClick={() =>
                    row.url &&
                    window.open(
                      (useOldReddit
                        ? "https://old.reddit.com"
                        : "https://reddit.com") + row.url,
                      "_blank"
                    )
                  }
                />
                // </Tooltip>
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
