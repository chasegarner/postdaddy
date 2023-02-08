import { Flex, HStack } from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { ContentFile } from "../../api/content";
import { useDatePreferences } from "../../context/UserInfoContext";
import { formatBytes } from "../../utils";
import { ContentPreview, ContentType } from "../ContentPreview";
import RPTable, { Column } from "../RPTable";

interface Props {
  files: ContentFile[] | undefined;
  contextMenu?: (file: ContentFile, index: number) => React.ReactNode;
}

export function FilesTableView(props: Props) {
  const { timezone, use24HourTime } = useDatePreferences();

  const tableColumns: Column<ContentFile>[] = [
    {
      header: "",
      transformer: (file) => (
        <ContentPreview
          initialContentType={ContentType.Image}
          content={file.preview_url}
          nsfw={file.nsfw}
        ></ContentPreview>
      ),
    },
    {
      header: "Filename",
      transformer: (file) => file.filename,
    },
    {
      header: "Size",
      transformer: (file) => formatBytes(file.size),
    },
    {
      header: "Upload Date",
      transformer: (file) =>
        makeDateString(file.upload_date, timezone, use24HourTime),
    },
    {
      header: "Last Posted",
      transformer: (file) => {
        if (file.last_posted === "never") {
          return "never";
        }
        return makeDateString(file.last_posted, timezone, use24HourTime);
      },
    },
  ];

  if (props.contextMenu) {
    tableColumns.push({
      header: "",
      transformer: (file, index) => (
        <HStack>{props.contextMenu && props.contextMenu(file, index)}</HStack>
      ),
    });
  }

  return (
    <Flex overflowY={"scroll"} direction={"column"} flex={1}>
      <Flex overflowX={"auto"}>
        {props.files?.length !== 0 && (
          <RPTable
            columns={tableColumns}
            keyGetter={(item) => item.id}
            rows={props.files}
          />
        )}
      </Flex>
    </Flex>
  );
}

function makeDateString(
  iso_date: string,
  timezone: string | undefined,
  use24HourTime: boolean
) {
  const userLang = navigator.language;
  return DateTime.fromISO(iso_date)
    .setZone(timezone)
    .setLocale(userLang)
    .toLocaleString({
      year: "numeric",
      day: "numeric",
      month: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
    });
}
