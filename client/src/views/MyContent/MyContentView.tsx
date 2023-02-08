import { Stack, useDisclosure, useToast } from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../api/base";
import {
  ContentFile,
  getAllContent,
  GetAllContentResponse,
  getAllTags,
  ContentTag,
  createTag,
} from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import { FilesTableView } from "../../components/content/FilesTableView";
import { Uploader } from "../../components/uploader/Uploader";
import { showApiError } from "../../context/NotificationContext";
import {
  reloadUserInfo,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { Paginator } from "../../utilities/new-page";
import { setPageTitle } from "../../utils";
import { AppContextFileStatusBar } from "./components/FileStatusBar";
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
      <Stack height={"100vh"} flex="1" spacing={0}>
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
            contextMenu={(file, index) => (
              <FileActionsMenu
                file={file}
                fileIndex={index}
                updateFile={updateFileData}
                deleteFile={deleteFile}
                setFileLoading={() => {}}
                tags={fileTags}
                createTag={async (value) => {
                  const [success, response] = await createTag(value, "#13005A");
                  if (success) {
                    return true;
                  }
                  return false;
                }}
              />
            )}
          />
          <AppContextFileStatusBar />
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
