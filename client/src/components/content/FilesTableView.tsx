import {
  Box,
  Button,
  Center,
  Checkbox,
  Flex,
  HStack,
  Heading,
  Icon,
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
import { useDatePreferences } from "../../context/ApplicationStateContext";
import { ContentPreview, typeToContentType } from "../ContentPreview";
import { TanChakraTable } from "../TanChakraTable";
import { NoFilesView } from "./NoFilesView";
import {
  makeShortFormatDate,
  makeVeryShortFormatDate,
} from "../../utilities/date";
import { useIsDesktop } from "../../hooks/desktop";
import { FaExclamationTriangle } from "react-icons/fa";
import {
  formatBytes,
  truncateStringWithEllipsis,
} from "../../utilities/string";

interface HideColumns {
  size?: boolean;
}

interface Props {
  files: ContentFile[] | undefined;
  hasNext: boolean;
  loadNext: () => void;
  hasError: boolean;
  isLoading: boolean;
  forceLoadingSpinner?: boolean;
  lastColumnControls?: (file: ContentFile, index: number) => React.ReactNode;
  hideColumns?: HideColumns;
  filenameTruncateLength?: number;
  onUploadClick?: () => void;
  selectedFiles: ContentFile[];
  setSelectedFiles?: (index: ContentFile[]) => void;
  clearFilters?: () => void;
}

export function FilesTableView(props: Props) {
  const {
    files,
    lastColumnControls,
    selectedFiles,
    setSelectedFiles,
    hasNext,
    hasError,
    loadNext,
    isLoading,
    forceLoadingSpinner,
    filenameTruncateLength,
    hideColumns,
    onUploadClick,
    clearFilters,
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

  const truncateAt = filenameTruncateLength ?? 40;
  const columnHelper = createColumnHelper<ContentFile>();

  const tableColumns: ColumnDef<any, any>[] = React.useMemo(() => {
    const columns: ColumnDef<any, any>[] = [];

    if (isDesktop) {
      if (setSelectedFiles) {
        columns.push({
          id: "select",
          cell: ({ row }) => (
            <div
              aria-hidden="true"
              onClick={(e) => {
                // This is here since onClick isn't registered by Chakra UI's checkbox
                e.stopPropagation();
              }}
            >
              <Checkbox
                isChecked={row.getIsSelected()}
                isDisabled={!row.getCanSelect()}
                isIndeterminate={row.getIsSomeSelected()}
                onChange={(e) => {
                  e.stopPropagation();
                  row.toggleSelected(true);
                }}
                size="lg"
              />
            </div>
          ),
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
                  <Text>
                    {truncateStringWithEllipsis(filename, truncateAt)}
                  </Text>
                </Tooltip>
              ) : (
                <Text>{filename}</Text>
              );
            return (
              <HStack spacing={5}>
                <ContentPreview
                  content={info.row.original.preview_url}
                  initialContentType={typeToContentType[info.row.original.type]}
                  nsfw={info.row.original.classification !== "sfw"}
                />
                {innerContent}
              </HStack>
            );
          },
        }),
      );

      const hideSize = hideColumns?.size === true;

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
            cell: (props) => {
              const { row } = props;
              return (
                <HStack>{lastColumnControls(row.original, row.index)}</HStack>
              );
            },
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
              filename.length > truncateAt ? (
                <Tooltip label={filename}>
                  <Text>
                    {truncateStringWithEllipsis(filename, truncateAt)}
                  </Text>
                </Tooltip>
              ) : (
                <Text>{filename}</Text>
              );
            return (
              <HStack align="center" pl="4" spacing={5}>
                <ContentPreview
                  content={info.row.original.preview_url}
                  initialContentType={typeToContentType[info.row.original.type]}
                  nsfw={info.row.original.classification !== "sfw"}
                  disablePopover
                />
                <HStack
                  borderBottom="1px"
                  borderColor={borderColor}
                  flex={1}
                  justify="space-between"
                  pb="11px"
                  pt="3"
                >
                  <Stack>
                    {innerContent}
                    <HStack align="center" spacing={1}>
                      <Text color="muted" fontSize="xs">
                        {makeVeryShortFormatDate(
                          info.row.original.upload_date,
                          timezone,
                          false,
                        )}
                      </Text>
                      <Text color="muted" fontSize="6px">
                        •
                      </Text>
                      <Text color="muted" fontSize="xs">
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
    setSelectedFiles,
    hideColumns,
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
      const indices = new Set(Object.keys(newSelection).map(Number));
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

  if (hasError) {
    return (
      <Center flex={1}>
        <Stack align="center" justify="center">
          <Icon mb={1} as={FaExclamationTriangle} boxSize="10" />
          <Heading size={isDesktop ? "sm" : "xs"} textAlign="center">
            Error Loading Files
          </Heading>
          <Text fontSize={isDesktop ? "lg" : "md"} textAlign="center">
            Please try again later.
          </Text>
        </Stack>
      </Center>
    );
  }

  if (forceLoadingSpinner || files === undefined) {
    return (
      <Center flex={1}>
        <Spinner mt={isDesktop ? undefined : 10} size="xl" />
      </Center>
    );
  }

  if (files.length === 0) {
    return (
      <NoFilesView
        onUploadClick={onUploadClick}
        onClearFilters={clearFilters}
      />
    );
  }

  return (
    <Flex direction="column" flex={1} height="100%" overflowY="scroll">
      <Flex direction="column" overflowX="auto">
        {files?.length !== 0 && <TanChakraTable stickyHeaders table={table} />}
        {hasNext && (
          <Button
            colorScheme="blue"
            flexShrink={0}
            isLoading={isLoading}
            loadingText="Loading more..."
            mx="3"
            my="3"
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
      />
    </Flex>
  );
}
