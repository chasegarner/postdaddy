import { runDeleteRequest, runPostRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

interface ConnectRedditAccountResponse {
  redirect_uri: string;
}

export async function connectRedgifsAccount(): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("redgifs/connect-account")
  );
  return makeApiResponse(response);
}

export async function deleteRedgifsAccount(
  username: string
): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runDeleteRequest(getApiEndpoint("redgifs/account"), {
    username,
  });
  return makeApiResponse(response);
}
