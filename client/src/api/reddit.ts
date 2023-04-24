import { runDeleteRequest, runPostRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface ConnectRedditAccountResponse {
  redirect_uri: string;
}

export async function connectRedditAccount(): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("reddit/connect-account")
  );
  return makeApiResponse(response);
}

interface PreviewRemoveRedditAccountResponse {
  scheduled: number;
}

export async function previewDeleteRedditAccount(
  username: string
): AsyncApiResponse<PreviewRemoveRedditAccountResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/account/preview"),
    {
      username,
    }
  );
  return makeApiResponse(response);
}

interface RemoveRedditAccountResponse {
  deleted: string;
}

export async function removeRedditAccount(
  username: string
): AsyncApiResponse<RemoveRedditAccountResponse> {
  const response = await runDeleteRequest(getApiEndpoint("reddit/account"), {
    username,
  });
  return makeApiResponse(response);
}

export async function skipRedditOnboarding(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(getApiEndpoint("reddit/skip-onboard"));
  return makeApiResponse(response);
}
