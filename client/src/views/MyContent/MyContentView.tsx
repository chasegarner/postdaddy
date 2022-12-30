import {
  Flex,
  HStack,
  IconButton,
  Stack,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaTrash } from "react-icons/fa";
import { ApiErrorType } from "../../api/base";
import {
  ContentFile,
  deleteFiles,
  getAllContent,
  GetAllContentResponse,
} from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import { ContentPreview, ContentType } from "../../components/ContentPreview";
import RPTable, { Column } from "../../components/RPTable";
import { Uploader } from "../../components/uploader/Uploader";
import { showApiError } from "../../context/NotificationContext";
import { useDatePreferences } from "../../context/UserInfoContext";
import { Paginator } from "../../utilities/new-page";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ContentSortBy, ContentSortOrder } from "./SortMenu";

interface FileCursor {
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  cursor?: string;
}

const initialCursor: FileCursor = {
  sortBy: "name",
  sortOrder: "ascending",
} as const;

export function MyContentView() {
  const toast = useToast();

  const uploaderDisclosure = useDisclosure();

  const [sortOrder, setSortOrder] =
    React.useState<ContentSortOrder>("ascending");
  const [sortBy, setSortBy] = React.useState<ContentSortBy>("name");

  async function requestMaker(
    cursor: FileCursor
  ): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
    console.log(sortBy);
    console.log(sortOrder);
    const [success, response] = await getAllContent(
      cursor.sortBy,
      cursor.sortOrder,
      cursor.cursor
    );
    if (success) {
      return [true, response];
    }
    return [false, response];
  }

  function dataLoader(response: GetAllContentResponse) {
    return response.files;
  }

  function cursorBuilder(
    response: GetAllContentResponse,
    lastCursor: FileCursor
  ) {
    if (response.cursor === undefined) {
      return false;
    }
    return {
      sortBy: lastCursor.sortBy,
      sortOrder: lastCursor.sortOrder,
      cursor: response.cursor,
    };
  }

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load files", error);
    return true;
  }

  function onSuccess(
    data: ContentFile[],
    lastCursor: FileCursor,
    hasNext: boolean
  ) {
    setFiles(data);
  }

  const [files, setFiles] = React.useState<ContentFile[] | undefined>();
  const [filePaginator] = React.useState(
    new Paginator(
      {
        requestMaker,
        dataLoader,
        cursorBuilder,
        onError,
        onSuccess,
      },
      initialCursor
    )
  );

  function updateFileData(index: number, file: ContentFile) {
    setFiles(filePaginator.updateItem(index, file));
  }

  React.useEffect(() => {
    console.log("Reloading data");
    setFiles(undefined);
    filePaginator.reset({
      sortBy,
      sortOrder,
    });
    filePaginator.loadData();
  }, [sortBy, sortOrder]);

  return (
    <Stack padding={6} spacing={6}>
      <ContentToolbar
        onUploadClick={uploaderDisclosure.onOpen}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onChangeSortBy={(value) => setSortBy(value)}
        onChangeSortOrder={(value) => setSortOrder(value)}
      />
      <Uploader
        isOpen={uploaderDisclosure.isOpen}
        onClose={uploaderDisclosure.onClose}
      />
      <FilesTableView files={files} updateFile={updateFileData} />
    </Stack>
  );
}

function formatBytes(a: number, b = 2) {
  if (!+a) return "0 Bytes";
  const c = 0 > b ? 0 : b,
    d = Math.floor(Math.log(a) / Math.log(1024));
  return `${parseFloat((a / Math.pow(1024, d)).toFixed(c))} ${
    ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"][d]
  }`;
}

interface FilesTableViewProps {
  files: ContentFile[] | undefined;
  updateFile: (index: number, file: ContentFile) => void;
}

function FilesTableView(props: FilesTableViewProps) {
  const { showModal } = useActionModal();

  const { timezone, use24HourTime } = useDatePreferences();

  const tableColumns: Column<ContentFile>[] = [
    {
      header: "",
      transformer: (file) => (
        <ContentPreview
          initialContentType={ContentType.Image}
          content={file.url}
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
    {
      header: "",
      transformer: (file, index) => (
        <HStack>
          <IconButton
            icon={<FaTrash />}
            aria-label={`Delete ${file.filename}`}
            onClick={() =>
              showModal({
                title: "Confirm Delete",
                children: <>Delete file {`${file.filename}`}?</>,
                action: async (close, setLoading) => {
                  setLoading(true);
                  await deleteFiles([file.id]);
                  setLoading(false);
                  close();
                },
                actionButtonText: `Delete "${file.filename}"`,
                actionButtonProps: { colorScheme: "red" },
              })
            }
          />
          <FileActionsMenu
            file={file}
            fileIndex={index}
            updateFile={props.updateFile}
            setFileLoading={() => {}}
          />
        </HStack>
      ),
    },
  ];

  return (
    <Flex flex={1} overflowX="auto">
      <RPTable
        columns={tableColumns}
        keyGetter={(item) => item.id}
        rows={props.files}
      />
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
