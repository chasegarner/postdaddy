import { LifecycleStatus } from "../model/posts";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "../client";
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
    getApiEndpoint("reddit/connect-account"),
  );
  return makeApiResponse(response);
}

interface PreviewRemoveRedditAccountResponse {
  scheduled: number;
}

export async function previewDeleteRedditAccount(
  username: string,
): AsyncApiResponse<PreviewRemoveRedditAccountResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/account/preview"),
    {
      username,
    },
  );
  return makeApiResponse(response);
}

interface RemoveRedditAccountResponse {
  deleted: string;
}

export async function removeRedditAccount(
  username: string,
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

interface LinkRedgifsAccountToRedditAccountResponse
  extends GenericSuccessResponse {
  linked: string;
}

export async function linkRedgifsAccountToRedditAccount(
  redditUsername: string,
  redgifsUsername: string,
): AsyncApiResponse<LinkRedgifsAccountToRedditAccountResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/account/link/redgifs"),
    {
      reddit: redditUsername,
      redgifs: redgifsUsername,
    },
  );
  return makeApiResponse(response);
}

export async function unlinkRedgifsAccountFromRedditAccount(
  redditUsername: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/account/link/redgifs"),
    {
      reddit: redditUsername,
    },
  );
  return makeApiResponse(response);
}

export interface RedditAccountSettings {
  username: string;
  redgifs_account: string | null;
}

interface RedditAccountSettingsResponse extends GenericSuccessResponse {
  settings: RedditAccountSettings;
}

export async function getRedditAccountSettings(
  redditUsername: string,
): AsyncApiResponse<RedditAccountSettingsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/account/settings"),
    {
      reddit: redditUsername,
    },
  );
  return makeApiResponse(response);
}

interface GetRedditAccountFiltersResponse extends GenericSuccessResponse {
  accounts: string[];
}

export async function getRedditAccountFilters(
  status?: LifecycleStatus,
): AsyncApiResponse<GetRedditAccountFiltersResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/accounts"), {
    status,
  });
  return makeApiResponse(response);
}
