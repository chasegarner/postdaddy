import { ApiErrorType } from "../../api/base";
import {
  ContentClassification,
  ContentFile,
  getAllContent,
  GetAllContentResponse,
} from "../../api/content";
import { usePaginator } from "../../utilities/new-page";

export type ContentSortBy = "name" | "upload_date" | "last_posted";
export type ContentSortOrder = "ascending" | "descending";

export interface FileCursor {
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  tagFilter: string | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  contentClassificationFilter: ContentClassification | undefined;
  cursor?: string;
}

const initialCursor: FileCursor = {
  sortBy: "name",
  sortOrder: "ascending",
  tagFilter: undefined,
  fileTypeFilter: undefined,
  contentClassificationFilter: undefined,
} as const;

async function requestMaker(
  cursor: FileCursor
): Promise<[true, GetAllContentResponse] | [false, ApiErrorType]> {
  const [success, response] = await getAllContent(
    cursor.sortBy,
    cursor.sortOrder,
    cursor.tagFilter,
    cursor.contentClassificationFilter,
    cursor.fileTypeFilter,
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
    tagFilter: lastCursor.tagFilter,
    fileTypeFilter: lastCursor.fileTypeFilter,
    contentClassificationFilter: lastCursor.contentClassificationFilter,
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
