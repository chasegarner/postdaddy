import {
  Box,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  HStack,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../api/base";
import { useActionModal } from "../../components/ActionDialog";
import { FilesTableView } from "../../components/content/FilesTableView";
import { showApiError } from "../../context/NotificationContext";
import { setPageTitle } from "../../utils";
import { AppContextFileStatusBar } from "./components/FileStatusBar";
import { FileUploadModal } from "./components/FileUploadModal";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ManageTagsModal } from "./ManageTagsModal";
import { ContentPreviewSidebar } from "./ContentPreviewSidebar";
import { useIsDesktop } from "../../hooks/desktop";
import { useFiles } from "../../hooks/files";
import { ContentFile } from "../../api/content";

export function MyContentView() {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const { pushModal } = useActionModal();

  React.useEffect(() => {
    setPageTitle("My Content");
  }, []);

  const onLoadFilesError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load files", error);
      return true;
    },
    [toast]
  );

  const onLoadTagsError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load file tags", error);
    },
    [toast]
  );

  const filesData = useFiles({
    onLoadFilesError,
    onLoadTagsError,
  });

  const {
    reloadFileView,
    fileTags,
    sortBy,
    sortOrder,
    contentClassificationFilter,
    fileTypeFilter,
    setSortBy,
    setSortOrder,
    setContentClassificationFilter,
    setFileTypeFilter,
    files,
    selectedFiles,
    setSelectedFiles,
    addFileTag,
    deleteFileTag,
    onDeleteFile,
    fileStats,
    updateFile,
    tagFilter,
    setTagFilter,
  } = filesData;

  React.useEffect(() => {
    console.log("One or more functions have been updated");
  }, [
    reloadFileView,
    setSortBy,
    setSortOrder,
    setContentClassificationFilter,
    setFileTypeFilter,
    setSelectedFiles,
    addFileTag,
    deleteFileTag,
    onDeleteFile,
    updateFile,
    setTagFilter,
  ]);

  function onUploadClick() {
    pushModal(FileUploadModal, {
      onUploadComplete: () => {
        reloadFileView();
      },
    });
  }

  const lastColumnControls = React.useCallback(
    (file: ContentFile, index: number) => (
      <FileActionsMenu
        file={file}
        onUpdateFile={updateFile}
        onDeleteFile={onDeleteFile}
        setFileLoading={() => {}}
        allTags={fileTags}
        onAddTag={addFileTag}
        onDeleteTag={deleteFileTag}
      />
    ),
    [updateFile, onDeleteFile, fileTags, addFileTag, deleteFileTag]
  );

  return (
    <>
      <Stack height={"100vh"} flex="1" spacing={0}>
        <ContentToolbar
          allTags={fileTags ?? []}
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
          tagFilter={tagFilter}
          contentClassificationFilter={contentClassificationFilter}
          onChangeContentClassificationFilter={setContentClassificationFilter}
          fileTypeFilter={fileTypeFilter}
          onChangeFileTypeFilter={setFileTypeFilter}
          onChangeTagFilter={setTagFilter}
        />
        <Stack overflowY={"scroll"} flex="1" bg={"bg-surface"}>
          <HStack height={"100%"} spacing={0}>
            <FilesTableView
              files={files}
              selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles}
              onUploadClick={onUploadClick}
              lastColumnControls={lastColumnControls}
            />
            {isDesktop && selectedFiles.length > 0 && (
              <Box
                overflowY={"scroll"}
                height={"100%"}
                as="aside"
                w="sm"
                p="8"
                borderLeft={"1px"}
                borderColor={"gray.200"}
              >
                <ContentPreviewSidebar
                  files={selectedFiles}
                  onDeleteFile={onDeleteFile}
                  updateFile={updateFile}
                  allTags={fileTags}
                  onAddTag={addFileTag}
                  onDeleteTag={deleteFileTag}
                />
              </Box>
            )}
            {!isDesktop && files && (
              <Drawer
                isOpen={selectedFiles.length > 0}
                placement="right"
                size={"full"}
                onClose={() => setSelectedFiles([])}
              >
                <DrawerOverlay />
                <DrawerContent>
                  <DrawerCloseButton />
                  <DrawerHeader></DrawerHeader>
                  <DrawerBody mt="6" mb="10">
                    <ContentPreviewSidebar
                      files={selectedFiles}
                      onDeleteFile={onDeleteFile}
                      updateFile={updateFile}
                      allTags={fileTags}
                      onAddTag={addFileTag}
                      onDeleteTag={deleteFileTag}
                    />
                  </DrawerBody>
                </DrawerContent>
                <DrawerFooter />
              </Drawer>
            )}
          </HStack>
        </Stack>
        <AppContextFileStatusBar stats={fileStats} />
      </Stack>
    </>
  );
}
