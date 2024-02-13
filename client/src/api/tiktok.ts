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

interface DeleteTikTokAccountResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteTikTokAccount(
  username: string,
): AsyncApiResponse<DeleteTikTokAccountResponse> {
  const response = await runDeleteRequest(getApiEndpoint("tiktok/account"), {
    username,
  });
  return makeApiResponse(response);
}
