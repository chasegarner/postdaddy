import { runGetRequest, runPostRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface UploadBulkPostsResponse extends GenericSuccessResponse {
  import_id: string;
}

interface BaseError {
  type: "string";
}

export interface CsvUploadError {
  type: "csv";
  missing: string[];
  unknown: string[];
}

export interface NotACsvError {
  type: "badcsv";
}

export type ServerError = CsvUploadError | BaseError | NotACsvError;

export async function uploadAndImportPosts(
  file: string
): AsyncApiResponse<UploadBulkPostsResponse, ServerError> {
  const data = new FormData();
  data.append("file", file);
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts/import"),
    data,
    { localzone: Intl.DateTimeFormat().resolvedOptions().timeZone }
  );

  return makeApiResponse(response);
}

// TODO: Add typing for returned items
export async function getPendingPosts(
  importId: string
): AsyncApiResponse<any[]> {
  const response = await runGetRequest(getApiEndpoint("reddit/posts/import"), {
    import_id: importId,
  });
  return makeApiResponse(response);
}
