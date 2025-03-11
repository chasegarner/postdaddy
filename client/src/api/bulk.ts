import { z } from "zod";
import { validatedPostStubSchema } from "@/model/posts";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
} from "@/api/base";
import { CreateStandalonePostPayload } from "./post";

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

const bulkImportSessionSchema = z.object({
  import_id: z.string(),
  upload_date: z.string(),
  from_filename: z.string(),
  last_modified: z.string(),
});
export type BulkImportSession = z.infer<typeof bulkImportSessionSchema>;

const getOpenImportSessionsResponseSchema = z.object({
  sessions: z.array(bulkImportSessionSchema),
});
type GetOpenImportSessionResponse = z.infer<
  typeof getOpenImportSessionsResponseSchema
>;

export async function getOpenImportSessions(): ApiResponse<GetOpenImportSessionResponse> {
  return makeGetRequest(
    makeApiEndpoint("/reddit/posts/import"),
    getOpenImportSessionsResponseSchema,
  );
}

const uploadBulkPostsResponseSchema = z.object({
  import_id: z.string(),
  truncated: z.boolean(),
});
type UploadBulkPostsResponse = z.infer<typeof uploadBulkPostsResponseSchema>;

export async function uploadAndImportPosts(
  file: string,
  token: string,
  onProgress: (
    percent: number | undefined,
    loaded: number,
    total: number | undefined,
  ) => void,
): ApiResponse<UploadBulkPostsResponse> {
  const data = new FormData();
  data.append("file", file);
  return await makePostRequest(
    makeApiEndpoint("/reddit/posts/import"),
    uploadBulkPostsResponseSchema,
    {
      formData: data,
      query: {
        token,
        localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    },
  );
}

const getImportedPostsResponseSchema = z.object({
  session: bulkImportSessionSchema,
  posts: z.array(validatedPostStubSchema),
});
export type GetImportedPostsResponse = z.infer<
  typeof getImportedPostsResponseSchema
>;

export async function getPendingPosts(
  importId: string,
  localzone: string,
): ApiResponse<GetImportedPostsResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}`),
    getImportedPostsResponseSchema,
    { json: { localzone } },
  );
}

const reloadPendingPostsResponseSchema = z.object({
  posts: z.array(validatedPostStubSchema),
});
type ReloadPendingPostsResponse = z.infer<
  typeof reloadPendingPostsResponseSchema
>;

export async function reloadPendingPosts(
  sessionId: string,
  entries: number[],
  localzone: string,
): ApiResponse<ReloadPendingPostsResponse> {
  return await makePostRequest(
    makeApiEndpoint(`/reddit/posts/import/${sessionId}/select`),
    reloadPendingPostsResponseSchema,
    {
      json: { entries, localzone },
    },
  );
}

const uploadAuthorizationTokenReponseSchema = z.object({
  token: z.string(),
});
type UploadAuthorizationTokenReponse = z.infer<
  typeof uploadAuthorizationTokenReponseSchema
>;

export async function getUploadAuthorizationToken(
  filename: string,
  checksum: string,
): ApiResponse<UploadAuthorizationTokenReponse> {
  return await makePutRequest(
    makeApiEndpoint("/reddit/posts/import"),
    uploadAuthorizationTokenReponseSchema,
    {
      json: { filename, checksum },
    },
  );
}

const deleteImportSessionResponseSchema = z.object({
  deleted: z.string(),
});
export type DeleteImportSessionResponse = z.infer<
  typeof deleteImportSessionResponseSchema
>;

export async function deleteImportSession(
  importId: string,
): ApiResponse<DeleteImportSessionResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}`),
    deleteImportSessionResponseSchema,
  );
}

const updatePendingPostResponseSchema = z.object({
  updated: validatedPostStubSchema,
});
export type UpdatePendingPostResponse = z.infer<
  typeof updatePendingPostResponseSchema
>;

export async function updatePendingPost(
  importId: string,
  index: number,
  post: CreateStandalonePostPayload,
): ApiResponse<UpdatePendingPostResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}/update/${index}`),
    updatePendingPostResponseSchema,
    { json: post },
  );
}

const deletePendingPostResponseSchema = z.object({
  deleted: z.number(),
});
export type DeletePendingPostResponse = z.infer<
  typeof deletePendingPostResponseSchema
>;

export async function deletePendingPost(
  importId: string,
  index: number,
): ApiResponse<DeletePendingPostResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}/delete/${index}`),
    deletePendingPostResponseSchema,
  );
}

const restorePendingPostResponseSchema = z.object({
  restored: z.number(),
});
type RestorePendingPostResponse = z.infer<
  typeof restorePendingPostResponseSchema
>;

export async function restorePendingPost(
  importId: string,
  index: number,
): ApiResponse<RestorePendingPostResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}/restore/${index}`),
    restorePendingPostResponseSchema,
  );
}

const confirmImportedPostsResponseSchema = z.object({
  accepted: z.array(z.number()),
  errors: z.record(z.number(), z.array(z.string())),
});
type ConfirmImportedPostsResponse = z.infer<
  typeof confirmImportedPostsResponseSchema
>;

// TODO (WGSI): Return type
export async function confirmPendingPosts(
  importId: string,
  localzone: string,
): ApiResponse<ConfirmImportedPostsResponse> {
  return await makePostRequest(
    makeApiEndpoint(`/reddit/posts/import/${importId}/accept`),
    confirmImportedPostsResponseSchema,
    { json: { localzone } },
  );
}
