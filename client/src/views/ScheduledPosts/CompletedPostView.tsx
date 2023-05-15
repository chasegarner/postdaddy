import React from "react";
import { PostTableView } from "./PostTableView";
import { BaseView } from "./NewBaseView";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import { HStack, IconButton } from "@chakra-ui/react";
import {
  FiArrowDown,
  FiArrowUp,
  FiExternalLink,
  FiTrash2,
} from "react-icons/fi";
import { CompletedPostRow } from "../../model/posts";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { PostPreview } from "./PostPreview";
import { Column } from "../../components/RPTable";
import { DateTime } from "luxon";
import { getWeekDateRangeFromStartDate } from "../../utilities/date";
import { setPageTitle } from "../../utils";
import { useActionModal } from "../../components/ActionDialog";
import { DeletedUploadContentModal } from "./components/DeleteUploadedContentModal";

export function CompletedPostView() {
  const appContext = useApplicationContext();

  const { pushModal } = useActionModal();

  const { timezone, use24HourTime } = useDatePreferences();
  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  React.useEffect(() => {
    setPageTitle("Completed Posts");
  }, []);

  return (
    <BaseView
      status="completed"
      dateRangeOptions={{
        mode: "past",
        initialRange: getWeekDateRangeFromStartDate(timezone, -6),
        managed: false,
      }}
      paginate={true}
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
        const columns: Column<CompletedPostRow>[] = [
          {
            header: "Content",
            accessor: "content",
            transformer: (data) => {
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
            header: "Account",
            accessor: "account",
          },
          {
            header: "Subreddit",
            transformer: (row) => {
              return `r/${row.content.subreddit}`;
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
            transformer: (row) => {
              const date = row.date_posted;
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
                  hour12: !use24HourTime,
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
                <HStack spacing={3}>
                  <IconButton
                    // isDisabled={row.status.startsWith("deleted")}
                    variant={"ghost"}
                    aria-label="view on Reddit"
                    icon={<FiExternalLink />}
                    onClick={() =>
                      row.link &&
                      window.open(
                        (useOldReddit
                          ? "https://old.reddit.com"
                          : "https://reddit.com") + row.link,
                        "_blank"
                      )
                    }
                  />
                  {row.upload !== null && (
                    <IconButton
                      variant={"ghost"}
                      aria-label="Delete post"
                      icon={<FiTrash2 />}
                      onClick={() => {
                        pushModal(DeletedUploadContentModal, {
                          uploadInfo: row.upload!,
                        });
                      }}
                    />
                  )}
                </HStack>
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
