import { Center, Flex, HStack, Spinner } from "@chakra-ui/react";
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { DateTime } from "luxon";
import React from "react";
import { ContentFile } from "../../api/content";
import { useDatePreferences } from "../../context/UserInfoContext";
import { formatBytes } from "../../utils";
import { ContentPreview, ContentType } from "../ContentPreview";
import { TanChakraTable } from "../TanChakraTable";

interface Props {
  files: ContentFile[] | undefined;
  contextMenu?: (file: ContentFile, index: number) => React.ReactNode;
}

export function FilesTableView(props: Props) {
  const { files, contextMenu } = props;
  const { timezone, use24HourTime } = useDatePreferences();

  const columnHelper = createColumnHelper<ContentFile>();

  const tableColumns = [
    columnHelper.display({
      id: "preview",
      cell: (info) => (
        <ContentPreview
          initialContentType={ContentType.Image}
          content={info.row.original.url}
          nsfw={info.row.original.nsfw}
        />
      ),
    }),
    columnHelper.accessor("filename", {
      header: () => "Filename",
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("size", {
      header: () => "Size",
      cell: (info) => formatBytes(info.getValue()),
    }),
    columnHelper.accessor("upload_date", {
      header: () => "Upload Date",
      cell: (info) => makeDateString(info.getValue(), timezone, use24HourTime),
    }),
    columnHelper.accessor("last_posted", {
      header: () => "Last Posted",
      cell: (info) => {
        if (info.getValue() === "never") {
          return "never";
        }
        return makeDateString(info.getValue(), timezone, use24HourTime);
      },
    }),
  ];

  if (contextMenu) {
    tableColumns.push(
      columnHelper.display({
        id: "contextMenu",
        cell: (props) => (
          <HStack>{contextMenu(props.row.original, props.row.index)}</HStack>
        ),
      })
    );
  }

  if (files === undefined) {
    return (
      <Center flex={1}>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  const table = useReactTable({
    data: files,
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <Flex overflowY={"scroll"} direction={"column"} flex={1}>
      <Flex overflowX={"auto"}>
        {files?.length !== 0 && <TanChakraTable table={table} />}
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
