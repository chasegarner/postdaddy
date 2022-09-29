import { runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface GetSubredditTimesResponse extends GenericSuccessResponse {
  data_status: "ready" | "pending";
  // display_name: string;
  data?: number[];
  times: {
    day: number;
    hour: number;
    minute: number;
  }[];
}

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
