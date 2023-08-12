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
  useColorModeValue,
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
import { ContentPreviewSidebar } from "./ContentPreviewSidebar";
import { useIsDesktop } from "../../hooks/desktop";
import { useFileSearchParams, useFiles } from "../../hooks/files";
import { ContentFile } from "../../api/content";
import { useSearchParams } from "react-router-dom";

export function MyContentView() {
  const toast = useToast();
  const isDesktop = useIsDesktop();
  const [searchParams, setSearchParams] = useSearchParams();

  const { pushModal } = useActionModal();

  React.useEffect(() => {
    setPageTitle("My Content");
  }, []);

  React.useEffect(() => {
    let uploadParam = searchParams.get("showUpload");

    if (uploadParam === "true") {
      onUploadClick();
    }

    searchParams.delete("showUpload");
    setSearchParams(searchParams);
  }, []);

  const onLoadFilesError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load files", error);
      return true;
    },
    [toast],
  );

  const onLoadTagsError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load file tags", error);
    },
    [toast],
  );

  const {
    sortOrder,
    setSortOrder,
    sortBy,
    setSortBy,
    contentClassificationFilter,
    setContentClassificationFilter,
    tagFilter,
    setTagFilter,
    fileTypeFilter,
    setFileTypeFilter,
    filtersEnabled,
    clearAllFilters,
  } = useFileSearchParams();

  const filesData = useFiles({
    sortBy,
    sortOrder,
    contentClassificationFilter,
    tagFilter,
    fileTypeFilter,
    onLoadFilesError,
    onLoadTagsError,
  });

  const {
    reloadFileView,
    fileTags,
    files,
    selectedFiles,
    setSelectedFiles,
    addFileTag,
    deleteFileTag,
    onDeleteFile,
    fileStats,
    updateFile,
    hasNext,
    loadNext,
    isLoading,
  } = filesData;

  function getInitialFilterToolbarState() {
    const open = getFiltersOpen() || filtersEnabled;

    if (open) {
      setFiltersOpen("true");
    }

    return open;
  }

  const [filterToolbarOpen, _setFilterToolbarOpen] = React.useState(
    getInitialFilterToolbarState(),
  );

  const setFilterToolbarOpen = (value: boolean) => {
    _setFilterToolbarOpen(value);
    setFiltersOpen(value === true ? "true" : "false");
  };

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
    [updateFile, onDeleteFile, fileTags, addFileTag, deleteFileTag],
  );

  const sidebarBorderColor = useColorModeValue("gray.200", "gray.700");

  return (
    <>
      <Stack height={"100vh"} flex="1" spacing={0}>
        <ContentToolbar
          allTags={fileTags ?? []}
          onUploadClick={onUploadClick}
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
          filtersEnabled={filtersEnabled}
          clearAllFilters={clearAllFilters}
          filterToolbarOpen={filterToolbarOpen}
          setFilterToolbarOpen={setFilterToolbarOpen}
        />
        <Stack overflowY={"scroll"} flex="1" bg={"bg-surface"}>
          <HStack height={"100%"} spacing={0}>
            <FilesTableView
              files={files}
              selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles}
              onUploadClick={onUploadClick}
              lastColumnControls={lastColumnControls}
              hasNext={hasNext}
              loadNext={loadNext}
              isLoading={isLoading}
            />
            {isDesktop && selectedFiles.length > 0 && (
              <Box
                overflowY={"scroll"}
                height={"100%"}
                as="aside"
                w="sm"
                p="8"
                borderLeft={"1px"}
                borderColor={sidebarBorderColor}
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
                <DrawerContent backgroundColor={"bg-surface"}>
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

function getFiltersOpen() {
  return localStorage.getItem("content-filters-open") === "true" ?? false;
}

function setFiltersOpen(value: string) {
  localStorage.setItem("content-filters-open", value);
}
