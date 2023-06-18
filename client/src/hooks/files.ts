import React from "react";
import { FileStats, getFileStats } from "../api/context";
import {
  ContentClassification,
  ContentFile,
  addTagToContent,
  deleteTagFromContent,
  getAllTags,
} from "../api/content";
import { ApiErrorType } from "../api/base";
import {
  ContentSortBy,
  ContentSortOrder,
  useFilePaginator,
} from "../views/MyContent/paging";

interface Props {
  onLoadFilesError: (error: ApiErrorType) => boolean;
  onLoadTagsError: (error: ApiErrorType) => void;
}

export function useFiles(props: Props) {
  const { onLoadTagsError, onLoadFilesError } = props;

  const { files, paginator, hasNext, isLoading } =
    useFilePaginator(onLoadFilesError);

  const updateFile = React.useCallback(
    (file: ContentFile) => {
      paginator.updateItemUsingId(file);
    },
    [paginator]
  );

  const [fileTags, setFileTags] = React.useState<string[] | undefined>();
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

  const loadFileTags = React.useCallback(async () => {
    const [success, response] = await getAllTags();

    if (success) {
      setFileTags(response.tags);
    } else {
      onLoadTagsError(response);
    }
  }, [onLoadTagsError]);

  const addFileTag = React.useCallback(
    async (file: ContentFile, tag: string) => {
      if (fileTags === undefined) {
        return;
      }
      const latestFile = paginator.getLatestItem(file);
      if (latestFile === undefined || latestFile.tags.includes(tag)) {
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
    },
    [fileTags, paginator, updateFile]
  );

  const deleteFileTag = React.useCallback(
    async (file: ContentFile, tag: string) => {
      if (fileTags === undefined) {
        return;
      }
      const latestFile = paginator.getLatestItem(file);
      if (latestFile === undefined) {
        return;
      }
      const [success, response] = await deleteTagFromContent(
        latestFile.id,
        tag
      );
      if (success) {
        const deletedTag = response.deleted;
        updateFile({
          ...latestFile,
          tags: [...latestFile.tags.filter((value) => value !== deletedTag)],
        });
      } else {
        updateFile({ ...latestFile });
      }
    },
    [fileTags, paginator, updateFile]
  );

  React.useEffect(() => {
    loadFileTags();
  }, []);

  React.useEffect(() => {
    // Should selected files be a computed property based on a stored set of file IDs instead?
    const selectedFileIds = new Set(selectedFiles.map((file) => file.id));
    setSelectedFiles(
      files?.filter((file) => selectedFileIds.has(file.id)) ?? []
    );
  }, [files]);

  const loadFileStats = React.useCallback(async () => {
    const [success, response] = await getFileStats();
    if (success) {
      setFileStats(response.stats);
    } else {
      setFileStats("error");
    }
  }, []);

  const reloadFileView = React.useCallback(() => {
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
    paginator,
    loadFileStats,
  ]);

  React.useEffect(() => {
    reloadFileView();
  }, [
    sortBy,
    sortOrder,
    tagFilter,
    fileTypeFilter,
    contentClassificationFilter,
  ]);

  const onDeleteFile = React.useCallback(
    (file: ContentFile) => {
      setSelectedFiles([]);
      paginator.deleteItem(file);
    },
    [paginator]
  );

  const loadNext = React.useCallback(() => {
    paginator.loadNext();
  }, [paginator]);

  return {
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
    hasNext,
    loadNext,
    isLoading,
  };
}
