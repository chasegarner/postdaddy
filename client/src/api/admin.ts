import { runPostRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

interface ConnectRedditAccountResponse {
  redirect_uri: string;
}

type AccountType = "indexing" | "indexing_sfw";

export async function connectServiceRedditAccount(
  type: AccountType
): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("admin/reddit/connect-service-account"),
    {
      type,
    }
  );
  return makeApiResponse(response);
}
