import React from "react";
import { ApiErrorType } from "../../api/base";
import {
  ContentClassification,
  ContentFile,
  getAllContent,
  GetAllContentResponse,
  getAllContentSubsequent,
  RedditPostDestinationFilter,
} from "../../api/content";
import { usePaginator } from "../../utilities/new-page";
import { RedditSubmissionFilter } from "../../hooks/files";

export const CONTENT_SORT_BY_VALUES = [
  "name",
  "upload_date",
  "last_posted",
] as const;
export type ContentSortBy = (typeof CONTENT_SORT_BY_VALUES)[number];
export type ContentSortOrder = "ascending" | "descending";

export interface FileCursor {
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  tagFilter: string | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  contentClassificationFilter: ContentClassification | undefined;
  redditSubmissionFilter: RedditSubmissionFilter | undefined;
  cursor?: string;
}

const initialCursor: FileCursor = {
  sortBy: "name",
  sortOrder: "ascending",
  tagFilter: undefined,
  fileTypeFilter: undefined,
  contentClassificationFilter: undefined,
  redditSubmissionFilter: undefined,
} as const;

async function requestMaker(
  cursor: FileCursor,
): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
  const [success, response] =
    cursor.cursor === undefined
      ? await getAllContent(
          cursor.sortBy,
          cursor.sortOrder,
          cursor.tagFilter,
          cursor.contentClassificationFilter,
          cursor.fileTypeFilter,
          makeRedditDestinationFilter(cursor.redditSubmissionFilter),
        )
      : await getAllContentSubsequent(cursor.cursor);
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
  lastCursor: FileCursor,
) {
  if (response.cursor === null) {
    return false;
  }
  return {
    sortBy: lastCursor.sortBy,
    sortOrder: lastCursor.sortOrder,
    tagFilter: lastCursor.tagFilter,
    fileTypeFilter: lastCursor.fileTypeFilter,
    contentClassificationFilter: lastCursor.contentClassificationFilter,
    redditSubmissionFilter: lastCursor.redditSubmissionFilter,
    cursor: response.cursor,
  };
}

export function useFilePaginator(onError: (error: ApiErrorType) => boolean) {
  const [loading, setLoading] = React.useState(false);

  const paginator = usePaginator(
    {
      requestMaker: async (cursor) => {
        setLoading(true);
        const result = await requestMaker(cursor);
        setLoading(false);
        return result;
      },
      dataLoader,
      cursorBuilder,
      onError,
      onSuccess: () => {},
    },
    (file) => file.id,
    initialCursor,
  );

  return {
    files: paginator.data,
    hasNext: paginator.hasNext,
    isLoading: loading,
    paginator: paginator.paginator,
  };
}

function makeRedditDestinationFilter(
  filter: RedditSubmissionFilter | undefined,
): RedditPostDestinationFilter | undefined {
  if (filter === undefined) {
    return undefined;
  }

  if (!filter.used) {
    return {
      status: "unused",
      subreddit: filter.subreddit ?? undefined,
    };
  }

  return {
    status: ["attention", "completed", "scheduled"],
    subreddit: filter.subreddit ?? undefined,
  };
}
