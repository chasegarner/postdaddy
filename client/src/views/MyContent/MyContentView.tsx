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
import { setPageTitle, sleep } from "../../utils";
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
    const uploadParam = searchParams.get("showUpload");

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

  const onAddTagError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to add tag", error);
    },
    [toast],
  );

  const onDeleteTagError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to delete tag", error);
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
    redditSubmissionFilter,
    setRedditSubmissionFilter,
    filtersEnabled,
    clearAllFilters,
  } = useFileSearchParams();

  const filesData = useFiles({
    sortBy,
    sortOrder,
    contentClassificationFilter,
    tagFilter,
    fileTypeFilter,
    redditSubmissionFilter,
    onLoadFilesError,
    onLoadTagsError,
    onAddTagError,
    onDeleteTagError,
  });

  const {
    reloadFileView,
    fileTags,
    files,
    selectedFiles,
    setSelectedFiles,
    hasError,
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
      onUploadComplete: async () => {
        await sleep(5000);
        reloadFileView();
      },
    });
  }

  const lastColumnControls = React.useCallback(
    (file: ContentFile, index: number) => (
      <FileActionsMenu
        allTags={fileTags}
        file={file}
        onAddTag={addFileTag}
        onDeleteFile={onDeleteFile}
        onDeleteTag={deleteFileTag}
        onUpdateFile={updateFile}
        setFileLoading={() => {}}
      />
    ),
    [updateFile, onDeleteFile, fileTags, addFileTag, deleteFileTag],
  );

  const sidebarBorderColor = useColorModeValue("gray.200", "gray.700");

  return (
    <Stack flex="1" height="100vh" spacing={0}>
      <ContentToolbar
        allTags={fileTags ?? []}
        clearAllFilters={clearAllFilters}
        contentClassificationFilter={contentClassificationFilter}
        fileTypeFilter={fileTypeFilter}
        redditSubmissionFilter={redditSubmissionFilter}
        filterToolbarOpen={filterToolbarOpen}
        filtersEnabled={filtersEnabled}
        onChangeContentClassificationFilter={setContentClassificationFilter}
        onChangeFileTypeFilter={setFileTypeFilter}
        onChangeSortBy={(value) => setSortBy(value)}
        onChangeSortOrder={(value) => setSortOrder(value)}
        onChangeTagFilter={setTagFilter}
        onChangeRedditSubmissionFilter={setRedditSubmissionFilter}
        onUploadClick={onUploadClick}
        setFilterToolbarOpen={setFilterToolbarOpen}
        sortBy={sortBy}
        sortOrder={sortOrder}
        tagFilter={tagFilter}
      />
      <Stack bg="bg-surface" flex="1" overflowY="scroll">
        <HStack height="100%" spacing={0}>
          <FilesTableView
            files={files}
            hasError={hasError}
            hasNext={hasNext}
            isLoading={isLoading}
            lastColumnControls={lastColumnControls}
            loadNext={loadNext}
            onUploadClick={onUploadClick}
            selectedFiles={selectedFiles}
            setSelectedFiles={setSelectedFiles}
            clearFilters={filtersEnabled ? clearAllFilters : undefined}
          />
          {isDesktop && selectedFiles.length > 0 && (
            <Box
              as="aside"
              borderLeft="1px"
              borderColor={sidebarBorderColor}
              height="100%"
              overflowY="scroll"
              p="8"
              w="sm"
            >
              <ContentPreviewSidebar
                allTags={fileTags}
                files={selectedFiles}
                onAddTag={addFileTag}
                onDeleteFile={onDeleteFile}
                onDeleteTag={deleteFileTag}
                updateFile={updateFile}
              />
            </Box>
          )}
          {!isDesktop && files && (
            <Drawer
              isOpen={selectedFiles.length > 0}
              onClose={() => setSelectedFiles([])}
              placement="right"
              size="full"
            >
              <DrawerOverlay />
              <DrawerContent backgroundColor="bg-surface">
                <DrawerCloseButton />
                <DrawerHeader />
                <DrawerBody mb="10" mt="6">
                  <ContentPreviewSidebar
                    allTags={fileTags}
                    files={selectedFiles}
                    onAddTag={addFileTag}
                    onDeleteFile={onDeleteFile}
                    onDeleteTag={deleteFileTag}
                    updateFile={updateFile}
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
  );
}

function getFiltersOpen() {
  return localStorage.getItem("content-filters-open") === "true" ?? false;
}

function setFiltersOpen(value: string) {
  localStorage.setItem("content-filters-open", value);
}
