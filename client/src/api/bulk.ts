import { ValidatedPostStub } from "@/model/posts";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";
import { CreateStandalonePostPayload } from "./post";

interface UploadBulkPostsResponse extends GenericSuccessResponse {
  import_id: string;
  truncated: boolean;
}

interface BaseError {
  type: "string";
}

export interface CsvUploadError {
  type: "csv";
  error: {
    missing: string[];
    unknown: string[];
  };
}

export interface NotACsvError {
  type: "badcsv";
}

export interface BadTokenError {
  type: "bad-token";
}

export interface CsvFieldConflictError {
  type: "conflict";
  error: {
    fields: string[];
  };
}

export interface DuplicateColumnsError {
  type: "duplicate-columns";
  error: {
    duplicates: [name: string, count: number][];
  };
}

export interface LimitExceededError {
  type: "limit-exceeded";
}

export type ServerError =
  | CsvUploadError
  | BaseError
  | NotACsvError
  | BadTokenError
  | CsvFieldConflictError
  | DuplicateColumnsError
  | LimitExceededError;

export interface BulkImportSession {
  import_id: string;
  upload_date: string;
  from_filename: string;
  last_modified: string;
}

interface GetOpenImportSessionResponse extends GenericSuccessResponse {
  sessions: BulkImportSession[];
}

export async function getOpenImportSessions(): AsyncApiResponse<GetOpenImportSessionResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/posts/import"));
  return makeApiResponse(response);
}

export async function uploadAndImportPosts(
  file: string,
  token: string,
  onProgress: (
    percent: number | undefined,
    loaded: number,
    total: number | undefined,
  ) => void,
): AsyncApiResponse<UploadBulkPostsResponse, ServerError> {
  const data = new FormData();
  data.append("file", file);
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts/import"),
    data,
    {
      token,
      localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    true,
    onProgress,
  );

  return makeApiResponse(response);
}

export interface GetImportedPostsResponse extends GenericSuccessResponse {
  session: BulkImportSession;
  posts: ValidatedPostStub[];
}

export async function getPendingPosts(
  importId: string,
  localzone: string,
): AsyncApiResponse<GetImportedPostsResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/posts/import"), {
    import_id: importId,
    localzone,
  });
  return makeApiResponse(response);
}

interface ReloadPendingPostsResponse extends GenericSuccessResponse {
  posts: ValidatedPostStub[];
}

export async function reloadPendingPosts(
  sessionId: string,
  entries: number[],
  localzone: string,
): AsyncApiResponse<ReloadPendingPostsResponse> {
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts/import/select"),
    {
      session: sessionId,
      entries,
      localzone,
    },
  );
  return makeApiResponse(response);
}

interface UploadAuthorizationTokenReponse extends GenericSuccessResponse {
  token: string;
}

export async function getUploadAuthorizationToken(
  filename: string,
  checksum: string,
): AsyncApiResponse<UploadAuthorizationTokenReponse, ServerError> {
  const response = await runPutRequest(getApiEndpoint("reddit/posts/import"), {
    filename,
    checksum,
  });
  return makeApiResponse(response);
}

export interface DeleteImportSessionResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteImportSession(
  importId: string,
): AsyncApiResponse<DeleteImportSessionResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/posts/import"),
    {
      import_id: importId,
    },
  );
  return makeApiResponse(response);
}

export interface UpdatePendingPostResponse extends GenericSuccessResponse {
  updated: ValidatedPostStub;
}

export async function updatePendingPost(
  importId: string,
  index: number,
  post: CreateStandalonePostPayload,
): AsyncApiResponse<UpdatePendingPostResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/posts/import/update"),
    {
      import_id: importId,
      index,
      post,
    },
  );
  return makeApiResponse(response);
}

export interface DeletePendingPostResponse extends GenericSuccessResponse {
  deleted: number;
}

export async function deletePendingPost(
  importId: string,
  index: number,
): AsyncApiResponse<DeletePendingPostResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/posts/import/delete"),
    {
      import_id: importId,
      index,
    },
  );
  return makeApiResponse(response);
}

interface RestorePendingPostResponse extends GenericSuccessResponse {
  restored: number;
}

export async function restorePendingPost(
  importId: string,
  index: number,
): AsyncApiResponse<RestorePendingPostResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/posts/import/restore"),
    {
      import_id: importId,
      index,
    },
  );
  return makeApiResponse(response);
}

interface ImportFailedUsageError {
  title: string;
  subreddit: string;
  error: "usage";
  period_start: string;
  period_end: string;
}

interface ImportFailedValidationError {
  title: string;
  subreddit: string;
  error: "validation";
}

type ImportFailedError = ImportFailedUsageError | ImportFailedValidationError;

interface ConfirmImportedPostsResponse extends GenericSuccessResponse {
  succeeded: number;
  errors?: Record<number, ImportFailedError>;
}

export async function confirmPendingPosts(
  importId: string,
  localzone: string,
): AsyncApiResponse<ConfirmImportedPostsResponse> {
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts/import/accept"),
    {
      import_id: importId,
      localzone,
    },
  );
  return makeApiResponse(response, new Set([200, 207]));
}
