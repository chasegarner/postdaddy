import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

export interface GetCreatorInsightsSuccessResponse {
  status: "ready";
}

interface GetCreatorInsightsPendingResponse {
  status: "pending";
}

interface GetCreatorInsightsFailedResponse {
  status: "failed";
  reason: string;
}

export type GetCreatorInsightsResponse =
  | GetCreatorInsightsSuccessResponse
  | GetCreatorInsightsPendingResponse
  | GetCreatorInsightsFailedResponse;

export async function getCreatorData(
  subreddit_name: string
): AsyncApiResponse<GetCreatorInsightsResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/data/user/all"), {
    name: subreddit_name,
  });
  return makeApiResponse(response);
}
