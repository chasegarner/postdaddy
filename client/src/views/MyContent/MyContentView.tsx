import {
  Flex,
  HStack,
  Stack,
  Text,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { ApiErrorType } from "../../api/base";
import {
  ContentFile,
  createTag,
  getAllContent,
  GetAllContentResponse,
  getAllTags,
  ContentTag,
} from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import { ContentPreview, ContentType } from "../../components/ContentPreview";
import RPTable, { Column } from "../../components/RPTable";
import { Uploader } from "../../components/uploader/Uploader";
import { showApiError } from "../../context/NotificationContext";
import {
  reloadUserInfo,
  useApplicationContext,
  useContextDispatch,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { Paginator } from "../../utilities/new-page";
import { formatBytes, setPageTitle } from "../../utils";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ManageTagsModal } from "./ManageTagsModal";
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
  const dispatch = useContextDispatch();

  const uploaderDisclosure = useDisclosure();
  const { pushModal } = useActionModal();

  const [fileTags, setFileTags] = React.useState<ContentTag[] | undefined>();

  const [sortOrder, setSortOrder] =
    React.useState<ContentSortOrder>("ascending");
  const [sortBy, setSortBy] = React.useState<ContentSortBy>("name");

  async function loadFileTags() {
    const [success, response] = await getAllTags();

    if (success) {
      setFileTags(response.tags);
    } else {
      showApiError(toast, "Failed to load file tags", response);
    }
  }

  React.useEffect(() => {
    loadFileTags();
    setPageTitle("My Content");
  }, []);

  async function requestMaker(
    cursor: FileCursor
  ): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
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

  function deleteFile(index: number) {
    setFiles(filePaginator.deleteItem(index));
  }

  function reloadFiles() {
    setFiles(undefined);
    filePaginator.reset({
      sortBy,
      sortOrder,
    });
    filePaginator.loadData();
  }

  React.useEffect(() => {
    reloadFiles();
    // TODO: This is a lot to have to reload to update 2 values...
    reloadUserInfo(dispatch);
  }, [sortBy, sortOrder]);

  return (
    <>
      <Stack height={"100vh"} flex="1" spacing={6}>
        <ContentToolbar
          onUploadClick={uploaderDisclosure.onOpen}
          onManageTagsClick={() =>
            pushModal(ManageTagsModal, {
              tags: fileTags,
            })
          }
          sortBy={sortBy}
          sortOrder={sortOrder}
          onChangeSortBy={(value) => setSortBy(value)}
          onChangeSortOrder={(value) => setSortOrder(value)}
        />
        <Stack overflowY={"scroll"} flex="1" bg={"bg-surface"}>
          <FilesTableView
            files={files}
            tags={fileTags}
            updateFile={updateFileData}
            deleteFile={deleteFile}
          />
          <FilesStatusBar />
        </Stack>
      </Stack>
      <Uploader
        isOpen={uploaderDisclosure.isOpen}
        onClose={uploaderDisclosure.onClose}
        onUploadComplete={reloadFiles}
      />
    </>
  );
}

interface FilesTableViewProps {
  files: ContentFile[] | undefined;
  tags: ContentTag[] | undefined;
  deleteFile: (index: number) => void;
  updateFile: (index: number, file: ContentFile) => void;
}

function FilesTableView(props: FilesTableViewProps) {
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
    {
      header: "",
      transformer: (file, index) => (
        <HStack>
          <FileActionsMenu
            file={file}
            fileIndex={index}
            updateFile={props.updateFile}
            deleteFile={props.deleteFile}
            setFileLoading={() => {}}
            tags={props.tags}
            createTag={async (value) => {
              const [success, response] = await createTag(value, "#13005A");
              if (success) {
                return true;
              }
              return false;
            }}
          />
        </HStack>
      ),
    },
  ];

  return (
    <Flex overflowY={"scroll"} direction={"column"} flex={1}>
      <Flex overflowX={"auto"}>
        <RPTable
          columns={tableColumns}
          keyGetter={(item) => item.id}
          rows={props.files}
        />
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

function FilesStatusBar() {
  const appContext = useApplicationContext();
  const fileCount = appContext.context.file_stats.count;
  const usedBytes = appContext.context.file_stats.size;
  const storageBytes = appContext.subscription.limits.storage_bytes;

  const remainingString =
    storageBytes === null
      ? ""
      : `, ${formatBytes(Math.max(storageBytes - usedBytes, 0))} available`;

  return (
    <Flex
      borderTop={"1px"}
      borderTopColor={useColorModeValue("gray.300", "gray.700")}
      bg={useColorModeValue("gray.100", "gray.900")}
      direction={"column"}
      py="3"
    >
      <Text
        color={useColorModeValue("gray.700", "gray.300")}
        fontSize={"sm"}
        cursor={"default"}
        userSelect={"none"}
        fontWeight={"medium"}
        align={"center"}
      >
        {fileCount} file{fileCount === 1 ? "" : "s"}, {formatBytes(usedBytes)}{" "}
        used{remainingString}
      </Text>
    </Flex>
  );
}
