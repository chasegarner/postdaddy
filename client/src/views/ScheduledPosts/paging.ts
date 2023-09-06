import React from "react";
import { ApiErrorType } from "../../api/base";
import { getPosts, GetPostsResponse } from "../../api/post";
import { LifecycleStatus } from "../../model/posts";
import { DateRange } from "../../utilities/date";
import { usePaginator } from "../../utilities/new-page";
import { SortOrder } from "./PostTableView";

interface PostCursor {
  order: SortOrder;
  selectedAccounts: string[];
  selectedSubreddits: string[];
  fileId: string | undefined;
  dateRange: DateRange | undefined;
  paginate: boolean;
  status: LifecycleStatus | undefined;
  cursor?: string;
}

async function requestMaker(
  cursor: PostCursor,
): Promise<[true, GetPostsResponse] | [false, ApiErrorType]> {
  const [success, response] = await getPosts(
    cursor.cursor
      ? { cursor: cursor.cursor }
      : buildQueryArgs(
          cursor.order,
          cursor.status,
          cursor.selectedAccounts,
          cursor.selectedSubreddits,
          cursor.fileId,
          cursor.dateRange,
          cursor.paginate,
        ),
  );
  if (success) {
    return [true, response];
  }
  return [false, response];
}

function dataLoader(response: GetPostsResponse) {
  return response.posts;
}

function cursorBuilder(
  response: GetPostsResponse,
  lastCursor: PostCursor,
): PostCursor | false {
  if (response.cursor === null) {
    return false;
  }
  return {
    selectedSubreddits: lastCursor.selectedSubreddits,
    selectedAccounts: lastCursor.selectedAccounts,
    fileId: lastCursor.fileId,
    order: lastCursor.order,
    dateRange: lastCursor.dateRange,
    cursor: response.cursor,
    status: lastCursor.status,
    paginate: lastCursor.paginate,
  };
}

export function usePostsPaginator(
  initialCursor: PostCursor,
  onError: (error: ApiErrorType) => boolean,
) {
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
    (post) => post.id,
    initialCursor,
  );

  return {
    posts: paginator.data,
    hasNext: paginator.hasNext,
    isLoading: loading,
    paginator: paginator.paginator,
    reloadPosts: () => paginator.paginator.reload(initialCursor),
  };
}

function buildQueryArgs(
  sortOrder: SortOrder,
  status: string | undefined,
  selectedAccounts: string[] | undefined,
  selectedSubreddits: string[] | undefined,
  fileId: string | undefined,
  dateRange: DateRange | undefined,
  paginate: boolean,
): Record<string, string | string[]> {
  const queryArgs: Record<string, string | string[]> = {};

  queryArgs["order"] = sortOrder;

  if (status) {
    queryArgs["status"] = status;
  }

  if (selectedAccounts) {
    queryArgs["accounts"] = selectedAccounts;
  }

  if (selectedSubreddits) {
    queryArgs["subreddits"] = selectedSubreddits;
  }

  if (fileId) {
    queryArgs["file_id"] = fileId;
  }

  if (dateRange) {
    queryArgs["start"] = dateRange["start"];
    queryArgs["end"] = dateRange["end"];
  }

  if (!paginate) {
    queryArgs["all"] = "true";
  }

  return queryArgs;
}
