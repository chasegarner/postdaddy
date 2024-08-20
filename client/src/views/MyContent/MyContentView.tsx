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
import { GeneralApiErrorType } from "@/api/base";
import { useActionModal } from "@/components/ActionDialog";
import { FilesTableView } from "@/components/content/FilesTableView";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "@/context/NotificationContext";
import { AppContextFileStatusBar } from "./components/FileStatusBar";
import { FileUploadModal } from "./components/FileUploadModal";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ContentPreviewSidebar } from "./ContentPreviewSidebar";
import { useIsDesktop } from "@/hooks/desktop";
import { useFileSearchParams, useFiles } from "@/hooks/files";
import { ContentFile, getUploadStatus } from "@/api/content";
import { useSearchParams } from "react-router-dom";
import { FileUploadReportModal } from "./components/FileUploadReportModal";
import { setPageTitle } from "@/utilities/title";
import { sleep } from "@/utilities/async";
import { useHideCrispOnMobile } from "@/hooks/crisp";

export function MyContentView() {
  const toast = useToast();
  const isDesktop = useIsDesktop();
  const [searchParams, setSearchParams] = useSearchParams();

  const { pushModal, showModal } = useActionModal();

  const [forceLoadingSpinner, setForceLoadingSpinner] = React.useState(false);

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

  useHideCrispOnMobile();

  const onLoadFilesError = React.useCallback(
    (error: GeneralApiErrorType) => {
      showErrorNotification(toast, "Failed to load files", error);
      return true;
    },
    [toast],
  );

  const onLoadTagsError = React.useCallback(
    (error: GeneralApiErrorType) => {
      showErrorNotification(toast, "Failed to load file tags", error);
    },
    [toast],
  );

  const onAddTagError = React.useCallback(
    (error: GeneralApiErrorType) => {
      showErrorNotification(toast, "Failed to add tag", error);
    },
    [toast],
  );

  const onDeleteTagError = React.useCallback(
    (error: GeneralApiErrorType) => {
      showErrorNotification(toast, "Failed to delete tag", error);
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

  const onUploadClick = React.useCallback(() => {
    pushModal(FileUploadModal, {
      onUploadComplete: async (uuids) => {
        setForceLoadingSpinner(true);
        await sleep(5_000);
        await Promise.all([
          reloadFileView(),
          getFileUploadStatus(uuids, toast, pushModal),
        ]);
        setForceLoadingSpinner(false);
      },
    });
  }, [toast, pushModal, reloadFileView, setForceLoadingSpinner]);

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
  const floatingDividerColor = useColorModeValue(
    "blackAlpha.200",
    "blackAlpha.700",
  );

  const toolbar = (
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
  );

  return (
    <Stack flex="1" height="100%" spacing={0}>
      {isDesktop && toolbar}
      {!isDesktop && (
        <Box
          backgroundColor="bg-canvas"
          borderBottom="1px"
          borderColor={floatingDividerColor}
          position="sticky"
          top={isDesktop ? 0 : "64px"}
          zIndex={1}
        >
          {toolbar}
        </Box>
      )}
      <Stack bg="bg-surface" flex="1" overflowY="scroll">
        <HStack height="100%" spacing={0}>
          <FilesTableView
            files={files}
            hasError={hasError}
            hasNext={hasNext}
            isLoading={isLoading}
            forceLoadingSpinner={forceLoadingSpinner}
            lastColumnControls={lastColumnControls}
            loadNext={loadNext}
            onUploadClick={onUploadClick}
            selectedFiles={selectedFiles}
            setSelectedFiles={setSelectedFiles}
            clearFilters={filtersEnabled ? clearAllFilters : undefined}
            filenameTruncateLength={isDesktop ? 40 : 21}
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
      {isDesktop && <AppContextFileStatusBar stats={fileStats} />}
    </Stack>
  );
}

function getFiltersOpen() {
  return localStorage.getItem("content-filters-open") === "true" ?? false;
}

function setFiltersOpen(value: string) {
  localStorage.setItem("content-filters-open", value);
}

async function getFileUploadStatus(
  uuids: string[],
  toast: ReturnType<typeof useToast>,
  pushModal: ReturnType<typeof useActionModal>["pushModal"],
) {
  const [success, response] = await getUploadStatus(uuids);

  if (success) {
    const succeededItems = response.items.filter(
      (file) => file !== null && file.type !== "error",
    );
    const failedItems = response.items.filter(
      (file) => file === null || file.type === "error",
    );

    const successfulSentence = `${succeededItems.length} file${
      succeededItems.length === 1 ? " was" : "s were"
    } uploaded successfully`;

    const failureSentence = `${failedItems.length} file${
      failedItems.length === 1 ? " was" : "s were"
    } not uploaded`;

    if (succeededItems.length > 0 && failedItems.length === 0) {
      showNotification(
        {
          title: "Upload Succeeded",
          description: `${successfulSentence}!`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else if (succeededItems.length > 0 && failedItems.length > 0) {
      showNotification(
        {
          title: "Upload Partially Succeeded",
          description: `${successfulSentence}, and ${failureSentence}.`,
          type: NotificationType.Warning,
          hasClose: true,
          primaryButton: {
            title: "See Details",
            onClick: () =>
              pushModal(FileUploadReportModal, { items: response.items }),
          },
        },
        toast,
        {
          autoclose: false,
        },
      );
    } else if (succeededItems.length === 0 && failedItems.length > 0) {
      showNotification(
        {
          title: "Upload Failed",
          description: `${failureSentence}.`,
          type: NotificationType.Error,
          hasClose: true,
          primaryButton: {
            title: "See Details",
            onClick: () =>
              pushModal(FileUploadReportModal, { items: response.items }),
          },
        },
        toast,
        {
          autoclose: false,
        },
      );
    }
  } else {
    showErrorNotification(
      toast,
      "Failed to retrieve file upload status",
      response,
    );
  }
}
