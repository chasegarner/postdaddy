import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

interface GetSubredditTimesSuccessResponse {
  status: "ready";
  data: number[];
}

interface GetSubredditTimesPendingResponse {
  status: "pending";
}

interface GetSubredditTimesFailedResponse {
  status: "failed";
  reason: string;
}

export type GetSubredditTimesResponse =
  | GetSubredditTimesSuccessResponse
  | GetSubredditTimesPendingResponse
  | GetSubredditTimesFailedResponse;

export async function getSubredditTimes(
  subreddit_name: string
): AsyncApiResponse<GetSubredditTimesResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddits/times"),
    {
      name: subreddit_name,
    }
  );
  return makeApiResponse(response);
}
