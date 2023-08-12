import {
  Box,
  Button,
  Center,
  Checkbox,
  Flex,
  HStack,
  Spinner,
  Stack,
  Text,
  Tooltip,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  ColumnDef,
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import React from "react";
import { ContentFile } from "../../api/content";
import { useDatePreferences } from "../../context/UserInfoContext";
import { formatBytes } from "../../utils";
import { ContentPreview, typeToContentType } from "../ContentPreview";
import { TanChakraTable } from "../TanChakraTable";
import { NoFilesView } from "./NoFilesView";
import {
  makeShortFormatDate,
  makeVeryShortFormatDate,
} from "../../utilities/date";
import { useIsDesktop } from "../../hooks/desktop";

interface HideColumns {
  size?: boolean;
}

interface Props {
  files: ContentFile[] | undefined;
  hasNext: boolean;
  loadNext: () => void;
  isLoading: boolean;
  lastColumnControls?: (file: ContentFile, index: number) => React.ReactNode;
  hideColumns?: HideColumns;
  filenameTruncateLength?: number;
  onUploadClick: () => void;
  selectedFiles: ContentFile[];
  setSelectedFiles?: (index: ContentFile[]) => void;
}

export function FilesTableView(props: Props) {
  const {
    files,
    lastColumnControls,
    selectedFiles,
    setSelectedFiles,
    hasNext,
    loadNext,
    isLoading,
  } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  const computedRowSelection = React.useMemo(() => {
    const selectedRowIds = new Set(selectedFiles.map((file) => file.id));
    const selectedRowIndices =
      files
        ?.map((file, index) => (selectedRowIds.has(file.id) ? index : -1))
        .filter((index) => index !== -1) ?? [];
    return Object.fromEntries(
      Object.entries(selectedRowIndices).map(([_, index]) => [
        `${index}`,
        true,
      ]),
    );
  }, [files, selectedFiles]);

  const borderColor = useColorModeValue("gray.200", "gray.700");

  const truncateAt = props.filenameTruncateLength ?? 40;
  const columnHelper = createColumnHelper<ContentFile>();

  const tableColumns: ColumnDef<any, any>[] = React.useMemo(() => {
    const columns: ColumnDef<any, any>[] = [];

    if (isDesktop) {
      if (props.setSelectedFiles) {
        columns.push({
          id: "select",
          cell: ({ row }) => {
            return (
              <div
                onClick={(e) => {
                  // This is here since onClick isn't registered by Chakra UI's checkbox
                  e.stopPropagation();
                }}
              >
                <Checkbox
                  size={"lg"}
                  isChecked={row.getIsSelected()}
                  isDisabled={!row.getCanSelect()}
                  isIndeterminate={row.getIsSomeSelected()}
                  onChange={(e) => {
                    e.stopPropagation();
                    row.toggleSelected(true);
                  }}
                />
              </div>
            );
          },
        });
      }

      columns.push(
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
                  initialContentType={typeToContentType[info.row.original.type]}
                  content={info.row.original.preview_url}
                  nsfw={info.row.original.classification !== "sfw"}
                />
                {innerContent}
              </HStack>
            );
          },
        }),
      );

      const hideSize = props.hideColumns?.size === true;

      if (!hideSize) {
        columns.push(
          columnHelper.accessor("size", {
            header: () => "Size",
            cell: (info) => formatBytes(info.getValue()),
          }),
        );
      }
      columns.push(
        columnHelper.accessor("upload_date", {
          header: () => "Upload Date",
          cell: (info) =>
            makeShortFormatDate(info.getValue(), timezone, use24HourTime),
        }),
        columnHelper.accessor("last_posted", {
          header: () => "Last Posted",
          cell: (info) => {
            if (info.getValue() === "never") {
              return "never";
            }
            return makeShortFormatDate(
              info.getValue(),
              timezone,
              use24HourTime,
            );
          },
        }),
      );

      if (lastColumnControls) {
        columns.push(
          columnHelper.display({
            id: "lastColumnControls",
            cell: (props) => (
              <HStack>
                {lastColumnControls(props.row.original, props.row.index)}
              </HStack>
            ),
          }),
        );
      }
    } else {
      columns.push(
        columnHelper.accessor("filename", {
          header: () => "",
          cell: (info) => {
            const filename = info.getValue();
            const innerContent =
              filename.length > 24 ? (
                <Tooltip label={filename}>
                  <Text>{filename.substring(0, 24)}...</Text>
                </Tooltip>
              ) : (
                <Text>{filename}</Text>
              );
            return (
              <HStack pl="4" spacing={5} align={"center"}>
                <ContentPreview
                  initialContentType={typeToContentType[info.row.original.type]}
                  content={info.row.original.preview_url}
                  nsfw={info.row.original.classification !== "sfw"}
                />
                <HStack
                  flex={1}
                  justify={"space-between"}
                  borderBottom={"1px"}
                  borderColor={borderColor}
                  pt="3"
                  pb="11px"
                >
                  <Stack>
                    {innerContent}
                    <HStack spacing={1} align={"center"}>
                      <Text color="muted" fontSize={"xs"}>
                        {makeVeryShortFormatDate(
                          info.row.original.upload_date,
                          timezone,
                          use24HourTime,
                        )}
                      </Text>
                      <Text color="muted" fontSize="6px">
                        •
                      </Text>
                      <Text color="muted" fontSize={"xs"}>
                        {formatBytes(info.row.original.size)}
                      </Text>
                    </HStack>
                  </Stack>
                  <Box pr="4">
                    {lastColumnControls?.(info.row.original, info.row.index)}
                  </Box>
                </HStack>
              </HStack>
            );
          },
        }),
      );
    }

    return columns;
  }, [
    isDesktop,
    props.setSelectedFiles,
    props.hideColumns,
    truncateAt,
    lastColumnControls,
    timezone,
    use24HourTime,
  ]);

  const onRowSelectionChange = React.useCallback(
    (state: any) => {
      const stateFn = state as any;
      const newSelection: Record<string, boolean> | undefined = stateFn();
      if (newSelection === undefined) {
        setSelectedFiles?.([]);
        return;
      }
      const indices = new Set(
        Object.keys(newSelection).map((index) => Number(index)),
      );
      if (files) {
        const newSelectedFiles = files.filter((file, index) =>
          indices.has(index),
        );
        setSelectedFiles?.(newSelectedFiles);
      } else {
        setSelectedFiles?.([]);
      }
    },
    [files, setSelectedFiles],
  );

  const table = useReactTable({
    data: files ?? [],
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: true,
    enableMultiRowSelection: false,
    onRowSelectionChange,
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
      <Flex overflowX={"auto"} direction={"column"}>
        {files?.length !== 0 && (
          <TanChakraTable table={table} stickyHeaders={true} />
        )}
        {hasNext && (
          <Button
            isLoading={isLoading}
            loadingText={"Loading more..."}
            colorScheme="blue"
            mx="3"
            my="3"
            flexShrink={0}
            onClick={loadNext}
          >
            Load more
          </Button>
        )}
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
