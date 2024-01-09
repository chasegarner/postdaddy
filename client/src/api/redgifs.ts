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

export async function connectRedgifsAccount(): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("redgifs/connect-account"),
  );
  return makeApiResponse(response);
}

export async function deleteRedgifsAccount(
  username: string,
): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runDeleteRequest(getApiEndpoint("redgifs/account"), {
    username,
  });
  return makeApiResponse(response);
}

export interface RedgifsAccountSettings {
  sexuality: string | null;
  tags: string[];
  private: boolean;
  keep_audio: boolean;
  linked_reddit_accounts: string[];
}

interface GetRedgifsAccountSettingsResponse extends GenericSuccessResponse {
  settings: RedgifsAccountSettings;
}

export async function getRedgifsAccountSettings(
  username: string,
): AsyncApiResponse<GetRedgifsAccountSettingsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("redgifs/account/settings"),
    {
      redgifs: username,
    },
  );
  return makeApiResponse(response);
}

export async function linkRedgifsAccountToSocialAccounts(
  username: string,
  redditAccounts: string[],
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("redgifs/account/link"), {
    redgifs: username,
    reddit: redditAccounts,
  });
  return makeApiResponse(response);
}
