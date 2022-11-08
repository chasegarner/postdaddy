import React from "react";
import PostTableView from "./PostTableView";
import { Link, useNavigate } from "react-router-dom";
import { BaseView } from "./NewBaseView";
import { Button, ButtonGroup, HStack, IconButton } from "@chakra-ui/react";
import { RiAddFill, RiArrowRightDownLine } from "react-icons/ri";
import { Paths } from "../../routes";
import { PostTable } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
import { Column } from "../../components/RPTable";
import { PostRow } from "../../model/posts";
import { PostPreview } from "./PostPreview";
import { useUserInfo } from "../../context/UserInfoContext";
import { FiArrowDown, FiArrowUp, FiEdit, FiTrash2 } from "react-icons/fi";
import { generateEndButtons } from "./common";
import { DateTime } from "luxon";

export function ScheduledPostView() {
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

  const navigate = useNavigate();

  return (
    <BaseView
      title="Scheduled Posts"
      description="See your scheduled posts."
      status="scheduled"
      viewMode="list"
      initialSortOrder="ascending"
      headerContent={
        <ButtonGroup size="sm">
          {/* <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button> */}
          <Button
            as={Link}
            to={Paths.CreatePost}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup>
      }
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
              const date = row.scheduled_date;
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
                  hour12: use12Hour,
                });
            },
          },
          {
            header: "",
            transformer: (postData) => {
              return generateEndButtons(
                (row) =>
                  navigate(`/posts/edit/${row["id"]}`, { replace: false }),
                promptDeleteRow,
                postData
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
