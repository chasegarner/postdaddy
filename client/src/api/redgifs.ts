import { runPostRequest } from "../utils";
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
