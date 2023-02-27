import React from "react";
import update from "immutability-helper";
import { ApiErrorType } from "../../api/base";
import {
  deleteImportSession,
  deletePendingPost,
  GetImportedPostsResponse,
  getPendingPosts,
  updatePendingPost,
} from "../../api/bulk";
import { ValidatedPostStub } from "../../model/posts";
import { CreateStandalonePostPayload } from "../../api/post";

interface UsePendingPostArguments {
  importId: string;
  normalizedTimezone: string;
  onLoadError: (response: ApiErrorType) => void;
}

export function usePendingPosts(args: UsePendingPostArguments) {
  const [importSessionResponse, setImportSessionResponse] = React.useState<
    GetImportedPostsResponse | "error" | undefined
  >(undefined);

  React.useEffect(() => {
    loadPosts();
  }, []);

  const [pageNumber, _setPageNumber] = React.useState(0);

  if (importSessionResponse === "error") {
    const errorString: "error" = "error";
    return {
      status: errorString,
    };
  }

  if (importSessionResponse?.status !== "success") {
    const loadingString: "loading" = "loading";
    return {
      status: loadingString,
    };
  }

  async function loadPosts() {
    const [success, response] = await getPendingPosts(
      args.importId,
      args.normalizedTimezone
    );
    if (success) {
      setImportSessionResponse(response);
      console.log("Response loaded");
    } else {
      setImportSessionResponse("error");
      args.onLoadError(response);
    }
  }

  return usePendingPostsSuccess(
    importSessionResponse,
    (session) => setImportSessionResponse(session),
    () => setImportSessionResponse(undefined),
    args,
    pageNumber,
    _setPageNumber
  );
}

export function usePendingPostsSuccess(
  importSession: GetImportedPostsResponse,
  mutateImportSession: (session: GetImportedPostsResponse) => void,
  clearImportSession: () => void,
  args: UsePendingPostArguments,
  pageNumber: number,
  _setPageNumber: (pageNumber: number) => void
) {
  // const [pageNumber, _setPageNumber] = React.useState(0);

  function setPageNumber(newPageNumber: number) {
    if (newPageNumber < 0) {
      _setPageNumber(0);
    } else {
      if (newPageNumber > maxPageNumber) {
        _setPageNumber(maxPageNumber);
      } else {
        _setPageNumber(newPageNumber);
      }
    }
  }

  async function deleteSession() {
    clearImportSession();
    return await deleteImportSession(args.importId);
  }

  async function updatePost(
    payload: CreateStandalonePostPayload,
    index: number
  ) {
    const result = await updatePendingPost(args.importId, index, payload);

    if (result[0]) {
      mutateImportSession(
        update(importSession, {
          posts: {
            [index - 1]: {
              $set: result[1].updated,
            },
          },
        })
      );
    }

    return result;
  }

  async function deletePost(row: ValidatedPostStub) {
    mutateImportSession(
      update(importSession, {
        posts: {
          [row.data.csv_index - 1]: {
            $set: {
              ...row,
              data: { ...row.data, marked_as_deleted: true },
            },
          },
        },
      })
    );
    const result = await deletePendingPost(
      importSession.session.import_id,
      row.data.csv_index
    );
    if (!result[0]) {
      mutateImportSession(
        update(importSession, {
          posts: {
            [row.data.csv_index - 1]: {
              $set: {
                ...row,
                data: { ...row.data, marked_as_deleted: false },
              },
            },
          },
        })
      );
    }
    return result;
  }

  const firstRow = pageNumber * 100;
  const lastRow = (pageNumber + 1) * 100;

  const pendingPosts = importSession.posts.filter(
    (row) =>
      row.data.marked_as_deleted === false &&
      row.data.marked_as_scheduled === false
  );
  const pendingPostCount = pendingPosts.length;
  const maxPageNumber = Math.floor((pendingPostCount - 1) / 100);

  const currentPagePosts = pendingPosts.slice(firstRow, lastRow);

  const validCount = pendingPosts.filter(
    (item) => item.data.errors === undefined || item.data.errors === null
  ).length;
  const invalidCount = pendingPostCount - validCount;

  const modifiedPostCount = pendingPosts.filter(
    (post) => post.data.edited_after_upload === true
  ).length;

  const previouslyImportedCount = importSession.posts.filter(
    (item) => item.data.marked_as_scheduled
  ).length;

  const readyString: "ready" = "ready";
  return {
    status: readyString,
    session: {
      id: importSession.session.import_id,
      sourceFilename: importSession.session.from_filename,
      delete: deleteSession,
    },
    posts: {
      stats: {
        uploaded: importSession.posts.length,
        imported: previouslyImportedCount,
        modified: modifiedPostCount,
        valid: validCount,
        invalid: invalidCount,
      },
      pending: {
        data: pendingPosts,
        count: pendingPostCount,
      },
      currentPage: {
        data: currentPagePosts,
        count: currentPagePosts.length,
      },
      update: updatePost,
      delete: deletePost,
    },
    paging: {
      goToNextPage: () => setPageNumber(pageNumber + 1),
      goToPreviousPage: () => setPageNumber(pageNumber - 1),
      goToFirstPage: () => setPageNumber(0),
      goToLastPage: () => setPageNumber(maxPageNumber),
      hasNextPage: maxPageNumber > pageNumber,
      hasPreviousPage: pageNumber > 0,
      firstRow: firstRow + 1,
      lastRow: Math.min(lastRow, currentPagePosts.length + firstRow),
    },
    display: {
      flair:
        importSession.posts.find((post) => post.data.content.flair !== null) !==
        undefined,
      deletion:
        importSession.posts.find(
          (post) => post.data.deletion_options != null
        ) !== undefined,
      comments:
        importSession.posts.find((post) =>
          post.data.content.comments
            ? post.data.content.comments.length > 0
            : false
        ) !== undefined,
      spoilers:
        importSession.posts.find(
          (post) => post.data.content.spoilers === true
        ) !== undefined,
    },
  };
}
