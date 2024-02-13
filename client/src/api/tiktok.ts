import { runDeleteRequest, runPostRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface ConnectTikTokAccountResponse {
  redirect_uri: string;
}

export async function connectTikTokAccount(): AsyncApiResponse<ConnectTikTokAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("tiktok/connect-account"),
  );
  return makeApiResponse(response);
}

interface PreviewDeleteTikTokAccountResponse {
  scheduled: number;
}

export async function previewDeleteRedditAccount(
  id: string,
): AsyncApiResponse<PreviewDeleteTikTokAccountResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("tiktok/account/preview"),
    {
      id,
    },
  );
  return makeApiResponse(response);
}

interface DeleteTikTokAccountResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteTikTokAccount(
  id: string,
): AsyncApiResponse<DeleteTikTokAccountResponse> {
  const response = await runDeleteRequest(getApiEndpoint("tiktok/account"), {
    id,
  });
  return makeApiResponse(response);
}
