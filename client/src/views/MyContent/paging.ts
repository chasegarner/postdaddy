import { ApiErrorType } from "../../api/base";
import { getAllContent, GetAllContentResponse } from "../../api/content";
import { usePaginator } from "../../utilities/new-page";
import { ContentSortBy, ContentSortOrder } from "./SortMenu";

export interface FileCursor {
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  cursor?: string;
}

const initialCursor: FileCursor = {
  sortBy: "name",
  sortOrder: "ascending",
} as const;

async function requestMaker(
  cursor: FileCursor
): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
  const [success, response] = await getAllContent(
    cursor.sortBy,
    cursor.sortOrder,
    cursor.cursor
  );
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
  lastCursor: FileCursor
) {
  if (response.cursor === undefined) {
    return false;
  }
  return {
    sortBy: lastCursor.sortBy,
    sortOrder: lastCursor.sortOrder,
    cursor: response.cursor,
  };
}

export function useFilePaginator(onError: (error: ApiErrorType) => boolean) {
  const paginator = usePaginator(
    {
      requestMaker,
      dataLoader,
      cursorBuilder,
      onError,
      onSuccess: () => {},
    },
    (file) => file.id,
    initialCursor
  );

  return {
    files: paginator.data,
    paginator: paginator.paginator,
  };
}
