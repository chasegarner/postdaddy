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
import {
  getAllTags,
  ContentFile,
  addTagToContent,
  deleteTagFromContent,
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
import { ContentClassification } from "../../api/content";
import { useIsDesktop } from "../../hooks/desktop";

export function MyContentView() {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const { pushModal } = useActionModal();

  const [fileTags, setFileTags] = React.useState<string[] | undefined>();
  const [popularTags, setPopularTags] = React.useState<string[] | undefined>();
  const [fileStats, setFileStats] = React.useState<
    FileStats | "error" | undefined
  >();

  const [selectedFiles, setSelectedFiles] = React.useState<ContentFile[]>([]);

  const [sortOrder, setSortOrder] =
    React.useState<ContentSortOrder>("ascending");
  const [sortBy, setSortBy] = React.useState<ContentSortBy>("name");

  const [fileTypeFilter, setFileTypeFilter] = React.useState<
    ContentFile["type"] | undefined
  >();
  const [contentClassificationFilter, setContentClassificationFilter] =
    React.useState<ContentClassification | undefined>();
  const [tagFilter, setTagFilter] = React.useState<string | undefined>();

  async function loadFileTags() {
    const [success, response] = await getAllTags();

    if (success) {
      setFileTags(response.tags);
      setPopularTags(response.popular);
    } else {
      showApiError(toast, "Failed to load file tags", response);
    }
  }

  async function addFileTag(file: ContentFile, tag: string) {
    if (fileTags === undefined) {
      return;
    }

    const latestFile = paginator.getLatestItem(file);

    if (latestFile === undefined) {
      return;
    }

    if (latestFile.tags.includes(tag)) {
      return;
    }

    const [success, response] = await addTagToContent(latestFile.id, tag);

    if (success) {
      const addedTag = response.added;
      updateFile({
        ...latestFile,
        tags: [...latestFile.tags, addedTag],
      });
      if (!fileTags.includes(addedTag)) {
        setFileTags([...fileTags, addedTag].sort());
      }
    } else {
      updateFile({ ...latestFile });
    }
  }

  async function deleteFileTag(file: ContentFile, tag: string) {
    if (fileTags === undefined) {
      return;
    }

    const latestFile = paginator.getLatestItem(file);

    if (latestFile === undefined) {
      return;
    }

    const [success, response] = await deleteTagFromContent(latestFile.id, tag);

    if (success) {
      const deletedTag = response.deleted;
      updateFile({
        ...latestFile,
        tags: [...latestFile.tags.filter((value) => value !== deletedTag)],
      });
    } else {
      updateFile({ ...latestFile });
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
      tagFilter,
      fileTypeFilter,
      contentClassificationFilter,
    });
    loadFileStats();
  }, [
    sortBy,
    sortOrder,
    tagFilter,
    fileTypeFilter,
    contentClassificationFilter,
  ]);

  function onUploadClick() {
    pushModal(FileUploadModal, {
      onUploadComplete: () => {
        paginator.reload({
          sortBy,
          sortOrder,
          tagFilter,
          fileTypeFilter,
          contentClassificationFilter,
        });
        loadFileStats();
      },
    });
  }

  const onDeleteFile = (file: ContentFile) => {
    setSelectedFiles([]);
    paginator.deleteItem(file);
  };

  const updateFile = (file: ContentFile) => {
    paginator.updateItemUsingId(file);
  };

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
              lastColumnControls={(file, index) => (
                <FileActionsMenu
                  file={file}
                  onUpdateFile={(file: ContentFile) =>
                    paginator.updateItemUsingId(file)
                  }
                  onDeleteFile={onDeleteFile}
                  setFileLoading={() => {}}
                  allTags={fileTags}
                  popularTags={popularTags}
                  onAddTag={addFileTag}
                  onDeleteTag={deleteFileTag}
                />
              )}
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
                  popularTags={popularTags}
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
                      popularTags={popularTags}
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
