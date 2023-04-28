import {
  Center,
  Checkbox,
  Flex,
  HStack,
  Spinner,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import {
  ColumnDef,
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
import { NoFilesView } from "./NoFilesView";

interface HideColumns {
  size?: boolean;
}

interface Props {
  files: ContentFile[] | undefined;
  lastColumnControls?: (file: ContentFile, index: number) => React.ReactNode;
  hideColumns?: HideColumns;
  filenameTruncateLength?: number;
  onUploadClick: () => void;
  selectedFiles: ContentFile[];
  setSelectedFiles?: (index: ContentFile[]) => void;
}

export function FilesTableView(props: Props) {
  const { files, lastColumnControls, selectedFiles, setSelectedFiles } = props;
  const { timezone, use24HourTime } = useDatePreferences();

  const selectedRowIds = new Set(selectedFiles.map((file) => file.id));
  const selectedRowIndices =
    files
      ?.map((file, index) => (selectedRowIds.has(file.id) ? index : -1))
      .filter((index) => index !== -1) ?? [];
  const computedRowSelection = Object.fromEntries(
    Object.entries(selectedRowIndices).map(([_, index]) => [`${index}`, true])
  );

  const truncateAt = props.filenameTruncateLength ?? 40;
  const columnHelper = createColumnHelper<ContentFile>();

  const tableColumns: ColumnDef<any, any>[] = [];

  if (props.setSelectedFiles) {
    tableColumns.push({
      id: "select",
      cell: ({ row }) => {
        return (
          <Checkbox
            size={"lg"}
            isChecked={row.getIsSelected()}
            isDisabled={!row.getCanSelect()}
            isIndeterminate={row.getIsSomeSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
        );
      },
    });
  }

  tableColumns.push(
    columnHelper.accessor("filename", {
      header: () => "Filename",
      cell: (info) => {
        const filename = info.getValue();
        const innerContent =
          filename.length > truncateAt ? (
            <Tooltip label={filename}>
              <Text>{filename.substring(0, truncateAt)}...</Text>
            </Tooltip>
          ) : (
            <Text>{filename}</Text>
          );
        return (
          <HStack spacing={5}>
            <ContentPreview
              initialContentType={
                info.row.original.type === "image"
                  ? ContentType.Image
                  : ContentType.Video
              }
              content={info.row.original.preview_url}
              nsfw={info.row.original.classification !== "sfw"}
            />
            {innerContent}
          </HStack>
        );
      },
    })
  );

  const hideSize = props.hideColumns?.size === true;

  if (!hideSize) {
    tableColumns.push(
      columnHelper.accessor("size", {
        header: () => "Size",
        cell: (info) => formatBytes(info.getValue()),
      })
    );
  }
  tableColumns.push(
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
    })
  );

  if (lastColumnControls) {
    tableColumns.push(
      columnHelper.display({
        id: "lastColumnControls",
        cell: (props) => (
          <HStack>
            {lastColumnControls(props.row.original, props.row.index)}
          </HStack>
        ),
      })
    );
  }

  const table = useReactTable({
    data: files ?? [],
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: true,
    enableMultiRowSelection: false,
    onRowSelectionChange: (state) => {
      const stateFn = state as any;
      const newSelection: Record<string, boolean> | undefined = stateFn();
      if (newSelection === undefined) {
        setSelectedFiles?.([]);
        return;
      }
      const indices = new Set(
        Object.keys(newSelection).map((index) => Number(index))
      );
      setSelectedFiles?.(
        files?.filter((file, index) => indices.has(index)) ?? []
      );
    },
    state: {
      rowSelection: computedRowSelection,
    },
  });

  if (files === undefined) {
    return (
      <Center flex={1}>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  if (files.length === 0) {
    return <NoFilesView onUploadClick={props.onUploadClick} />;
  }

  return (
    <Flex height={"100%"} overflowY={"scroll"} direction={"column"} flex={1}>
      <Flex overflowX={"auto"}>
        {files?.length !== 0 && <TanChakraTable table={table} />}
      </Flex>
      <Flex
        flex={1}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedFiles?.([]);
        }}
      ></Flex>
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
