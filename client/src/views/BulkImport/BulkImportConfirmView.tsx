import { Box } from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import RPTable, { Column } from "../../components/RPTable";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostStub } from "../../model/posts";

interface Props {
  postData: PostStub[] | undefined;
}

export function BulkImportConfirmView(props: Props) {
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

  const columns: Column<PostStub>[] = [
    {
      header: "Title",
      transformer: (data) => {
        return (
          <>
            {data.contents.title}
            {data.errors?.title && data.contents.title}
          </>
        );
      },
    },
    {
      header: "Content",
      transformer: (data) => {
        return data.contents.link || data.contents.content;
      },
    },
    {
      header: "Subreddit",
      transformer: (data) => {
        return `r/${data.contents.subreddit}`;
      },
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (data) => {
        const date = data.scheduled_date;
        const userLang = navigator.language;
        const display = DateTime.fromISO(date)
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
        return (
          <>
            {display}
            {data.errors?.post_at && data.errors.post_at}
          </>
        );
      },
    },
  ];

  return (
    <Box overflowX="auto">
      <RPTable columns={columns} rows={props.postData}></RPTable>
    </Box>
  );
}
