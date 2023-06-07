import React from "react";
import PostTableView from "./PostTableView";
import { useNavigate } from "react-router-dom";
import { BaseView } from "./NewBaseView";
import {
  HStack,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import { Column } from "../../components/RPTable";
import { PostRow } from "../../model/posts";
import { PostPreview } from "./PostPreview";
import { useDatePreferences } from "../../context/UserInfoContext";
import { FiArrowDown, FiArrowUp } from "react-icons/fi";
import { generateEndButtons } from "./common";
import { DateTime } from "luxon";
import {
  getMonthDateRangeFromStartDate,
  makeShortFormatDate,
} from "../../utilities/date";
import { setPageTitle } from "../../utils";
import { useIsDesktop } from "../../hooks/desktop";
import { FaEllipsisH } from "react-icons/fa";

export function ScheduledPostView() {
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  const navigate = useNavigate();

  React.useEffect(() => {
    setPageTitle("Scheduled Posts");
  }, []);

  return (
    <BaseView
      status="scheduled"
      dateRangeOptions={{
        mode: "future",
        initialRange: getMonthDateRangeFromStartDate(timezone),
        managed: false,
      }}
      paginate={true}
      initialSortOrder="ascending"
    >
      {(
        rows,
        sortOrder,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => {
        const columns: Column<PostRow>[] = isDesktop
          ? [
              {
                header: "Content",
                accessor: "content",
                transformer: (data: PostRow) => {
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
                    <div>Scheduled Date</div>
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
                accessor: "scheduled_date",
                transformer: (row: PostRow) => {
                  const date = row.date_scheduled;
                  const userLang = navigator.language;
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
                        additionalText={makeShortFormatDate(
                          data.date_scheduled,
                          timezone,
                          use24HourTime
                        )}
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
                  errorTitle={"No posts scheduled..."}
                  errorMessage={"For the current filters at least."}
                  errorButtonText={"Add one here..."}
                />
              }
            ></PostTable>
          </PostTableView>
        );
      }}
    </BaseView>
  );
}
