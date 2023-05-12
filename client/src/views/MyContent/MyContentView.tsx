import { HStack, Stack, useToast } from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../api/base";
import {
  getAllTags,
  ContentTag,
  createTag,
  ContentFile,
} from "../../api/content";
import { FileStats, getFileStats } from "../../api/context";
import { useActionModal } from "../../components/ActionDialog";
import { FilesTableView } from "../../components/content/FilesTableView";
import { showApiError } from "../../context/NotificationContext";
import { setPageTitle } from "../../utils";
import { AppContextFileStatusBar } from "./components/FileStatusBar";
import { FileUploadModal } from "./components/FileUploadModal";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ManageTagsModal } from "./ManageTagsModal";
import { useFilePaginator } from "./paging";
import { ContentSortBy, ContentSortOrder } from "./SortMenu";
import { ContentPreviewSidebar } from "./ContentPreviewSidebar";

export function MyContentView() {
  const toast = useToast();

  const { pushModal } = useActionModal();

  const [fileTags, setFileTags] = React.useState<ContentTag[] | undefined>();
  const [fileStats, setFileStats] = React.useState<
    FileStats | "error" | undefined
  >();

  const [selectedFiles, setSelectedFiles] = React.useState<ContentFile[]>([]);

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

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load files", error);
    return true;
  }

  const { files, paginator } = useFilePaginator(onError);

  React.useEffect(() => {
    // Should selected files be a computed property based on a stored set of file IDs instead?
    const selectedFileIds = new Set(selectedFiles.map((file) => file.id));
    setSelectedFiles(
      files?.filter((file) => selectedFileIds.has(file.id)) ?? []
    );
  }, [files]);

  async function loadFileStats() {
    const [success, response] = await getFileStats();

    if (success) {
      setFileStats(response.stats);
    } else {
      setFileStats("error");
    }
  }

  React.useEffect(() => {
    paginator.reload({
      sortBy,
      sortOrder,
    });
    loadFileStats();
  }, [sortBy, sortOrder]);

  function onUploadClick() {
    pushModal(FileUploadModal, {
      onUploadComplete: () => {
        paginator.reload({
          sortBy,
          sortOrder,
        });
        loadFileStats();
      },
    });
  }

  const onDeleteFile = (file: ContentFile) => {
    setSelectedFiles([]);
    paginator.deleteItemById(file.id);
  };

  const updateFile = (file: ContentFile) => {
    paginator.updateItemById(file);
  };

  return (
    <>
      <Stack height={"100vh"} flex="1" spacing={0}>
        <ContentToolbar
          onUploadClick={onUploadClick}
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
          <HStack height={"100%"} spacing={0}>
            <FilesTableView
              files={files}
              selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles}
              onUploadClick={onUploadClick}
              lastColumnControls={(file, index) => (
                <FileActionsMenu
                  file={file}
                  onUpdateFile={(file: ContentFile) =>
                    paginator.updateItem(index, file)
                  }
                  onDeleteFile={onDeleteFile}
                  setFileLoading={() => {}}
                  tags={fileTags}
                  createTag={async (value) => {
                    const [success, response] = await createTag(
                      value,
                      "#13005A"
                    );
                    if (success) {
                      return true;
                    }
                    return false;
                  }}
                />
              )}
            />
            {files && (
              <ContentPreviewSidebar
                files={selectedFiles}
                onDeleteFile={onDeleteFile}
                updateFile={updateFile}
              />
            )}
          </HStack>
        </Stack>
        <AppContextFileStatusBar stats={fileStats} />
      </Stack>
    </>
  );
}
