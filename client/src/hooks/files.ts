import React from "react";
import { FileStats, getFileStats } from "../api/context";
import {
  CONTENT_CLASSIFICATION_VALUES,
  ContentClassification,
  ContentFile,
  addTagToContent,
  deleteTagFromContent,
  getAllTags,
} from "../api/content";
import { GeneralApiErrorType } from "../api/base";
import {
  CONTENT_SORT_BY_VALUES,
  ContentSortBy,
  ContentSortOrder,
  useFilePaginator,
} from "../views/MyContent/paging";
import { useSearchParams } from "react-router-dom";
import { isBooleanString } from "../utilities/string";

export interface RedditSubmissionFilter {
  used: boolean;
  subreddit: string | null;
}

interface Props {
  sortOrder: ContentSortOrder;
  sortBy: ContentSortBy;
  contentClassificationFilter: ContentClassification | undefined;
  tagFilter: string | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  redditSubmissionFilter: RedditSubmissionFilter | undefined;
  onLoadFilesError: (error: GeneralApiErrorType) => boolean;
  onLoadTagsError: (error: GeneralApiErrorType) => void;
  onAddTagError?: (error: GeneralApiErrorType) => void;
  onDeleteTagError?: (error: GeneralApiErrorType) => void;
}

export function useFiles(props: Props) {
  const {
    sortOrder,
    sortBy,
    contentClassificationFilter,
    tagFilter,
    fileTypeFilter,
    redditSubmissionFilter,
    onLoadTagsError,
    onLoadFilesError,
    onAddTagError,
    onDeleteTagError,
  } = props;

  const { files, paginator, hasNext, isLoading } =
    useFilePaginator(onLoadFilesError);

  const updateFile = React.useCallback(
    (file: ContentFile) => {
      paginator.updateItemUsingId(file);
    },
    [paginator],
  );

  const [fileTags, setFileTags] = React.useState<string[] | undefined>();
  const [fileStats, setFileStats] = React.useState<
    FileStats | "error" | undefined
  >();

  const [selectedFiles, setSelectedFiles] = React.useState<ContentFile[]>([]);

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
        onAddTagError?.(response);
      }
    },
    [fileTags, paginator, updateFile, onAddTagError],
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
        tag,
      );
      if (success) {
        const deletedTag = response.deleted;
        updateFile({
          ...latestFile,
          tags: latestFile.tags.filter((value) => value !== deletedTag),
        });
      } else {
        updateFile({ ...latestFile });
        onDeleteTagError?.(response);
      }
    },
    [fileTags, paginator, updateFile, onDeleteTagError],
  );

  React.useEffect(() => {
    loadFileTags();
  }, []);

  React.useEffect(() => {
    // Should selected files be a computed property based on a stored set of file IDs instead?
    const selectedFileIds = new Set(selectedFiles.map((file) => file.id));
    setSelectedFiles(
      files?.filter((file) => selectedFileIds.has(file.id)) ?? [],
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

  const reloadFileView = React.useCallback(async () => {
    await Promise.all([
      paginator.reload({
        sortBy,
        sortOrder,
        tagFilter,
        fileTypeFilter,
        contentClassificationFilter,
        redditSubmissionFilter,
      }),
      loadFileStats(),
    ]);
  }, [
    sortBy,
    sortOrder,
    tagFilter,
    fileTypeFilter,
    contentClassificationFilter,
    redditSubmissionFilter,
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
    redditSubmissionFilter,
  ]);

  const onDeleteFile = React.useCallback(
    (file: ContentFile) => {
      setSelectedFiles([]);
      paginator.deleteItem(file);
    },
    [paginator],
  );

  const loadNext = React.useCallback(() => {
    paginator.loadNext();
  }, [paginator]);

  return {
    reloadFileView,
    fileTags,
    sortOrder,
    files,
    hasError: paginator.hasLoadError(),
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
  };
}

const fileTypes = ["image", "animation", "video"] as const;

export function useFileSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  let rawSortOrder = searchParams.get("order");
  if (rawSortOrder !== "ascending" && rawSortOrder !== "descending") {
    rawSortOrder = null;
  }

  const sortOrder = (rawSortOrder ?? "ascending") as ContentSortOrder;
  const setSortOrder = (order: ContentSortOrder | undefined) => {
    order === undefined
      ? searchParams.delete("order")
      : searchParams.set("order", order);
    setSearchParams(searchParams);
  };

  let rawSortBy = searchParams.get("sort");
  if (
    rawSortBy !== null &&
    !CONTENT_SORT_BY_VALUES.includes(rawSortBy as any)
  ) {
    rawSortBy = null;
  }

  const sortBy = (rawSortBy ?? "name") as ContentSortBy;
  const setSortBy = (sort: ContentSortBy | undefined) => {
    sort === undefined
      ? searchParams.delete("sort")
      : searchParams.set("sort", sort);
    setSearchParams(searchParams);
  };

  let rawContentClassificationFilter = searchParams.get("classification");
  if (
    rawContentClassificationFilter !== null &&
    !CONTENT_CLASSIFICATION_VALUES.includes(
      rawContentClassificationFilter as any,
    )
  ) {
    rawContentClassificationFilter = null;
  }

  const contentClassificationFilter =
    (rawContentClassificationFilter as ContentClassification) ?? undefined;
  const setContentClassificationFilter = (
    classification: ContentClassification | undefined,
  ) => {
    classification === undefined
      ? searchParams.delete("classification")
      : searchParams.set("classification", classification);
    setSearchParams(searchParams);
  };

  const tagFilter = searchParams.get("tag") ?? undefined;
  const setTagFilter = (tag: string | undefined) => {
    tag === undefined || tag.trim() === ""
      ? searchParams.delete("tag")
      : searchParams.set("tag", tag);
    setSearchParams(searchParams);
  };

  let rawFileTypeFilter = searchParams.get("type");
  if (
    rawFileTypeFilter !== null &&
    !fileTypes.includes(rawFileTypeFilter as any)
  ) {
    rawFileTypeFilter = null;
  }

  const fileTypeFilter =
    (rawFileTypeFilter as ContentFile["type"]) ?? undefined;
  const setFileTypeFilter = (fileType: string | undefined) => {
    fileType === undefined || fileType.trim() === ""
      ? searchParams.delete("type")
      : searchParams.set("type", fileType);
    setSearchParams(searchParams);
  };

  let submissionUsed = searchParams.get("used");
  if (submissionUsed !== null && !isBooleanString(submissionUsed)) {
    submissionUsed = null;
  }

  let submissionSubreddit = searchParams.get("subreddit");
  if (submissionSubreddit !== null && !submissionUsed) {
    submissionSubreddit = null;
  }

  const redditSubmissionFilter = React.useMemo(() => {
    return submissionUsed
      ? {
          used: submissionUsed.trim().toLowerCase() === "true",
          subreddit: submissionSubreddit,
        }
      : undefined;
  }, [submissionUsed, submissionSubreddit]);

  const setRedditSubmissionFilter = (
    filter: RedditSubmissionFilter | undefined,
  ) => {
    if (filter?.used !== undefined) {
      searchParams.set("used", `${filter.used}`);
      if (filter.subreddit !== null) {
        searchParams.set("subreddit", filter.subreddit);
      } else {
        searchParams.delete("subreddit");
      }
    } else {
      searchParams.delete("used");
      searchParams.delete("subreddit");
    }
    setSearchParams(searchParams);
  };

  const filtersEnabled = !(
    contentClassificationFilter === undefined &&
    tagFilter === undefined &&
    fileTypeFilter === undefined &&
    redditSubmissionFilter === undefined
  );
  function clearAllFilters() {
    setContentClassificationFilter(undefined);
    setTagFilter(undefined);
    setFileTypeFilter(undefined);
    setRedditSubmissionFilter(undefined);
  }

  return {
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
  };
}

interface UseFileSearchStateProps {
  initialSortOrder?: ContentSortOrder;
  initialSortBy?: ContentSortBy;
  initialContentClassificationFilter?: ContentClassification;
  initialTagFilter?: string;
  initialFileTypeFilter?: ContentFile["type"];
  initialRedditSubmissionFilter?: RedditSubmissionFilter;
}

export function useFileSearchState(props: UseFileSearchStateProps) {
  const [sortOrder, setSortOrder] = React.useState<ContentSortOrder>(
    props.initialSortOrder ?? "ascending",
  );
  const [sortBy, setSortBy] = React.useState<ContentSortBy>(
    props.initialSortBy ?? "upload_date",
  );
  const [contentClassificationFilter, setContentClassificationFilter] =
    React.useState<ContentClassification | undefined>(
      props.initialContentClassificationFilter,
    );
  const [tagFilter, setTagFilter] = React.useState<string | undefined>(
    props.initialTagFilter,
  );
  const [fileTypeFilter, setFileTypeFilter] = React.useState<
    ContentFile["type"] | undefined
  >(props.initialFileTypeFilter);

  const [redditSubmissionFilter, setRedditSubmissionFilter] = React.useState<
    RedditSubmissionFilter | undefined
  >(props.initialRedditSubmissionFilter);

  const filtersEnabled = !(
    contentClassificationFilter === undefined &&
    tagFilter === undefined &&
    fileTypeFilter === undefined
  );
  function clearAllFilters() {
    setContentClassificationFilter(undefined);
    setTagFilter(undefined);
    setFileTypeFilter(undefined);
  }

  return {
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
  };
}
