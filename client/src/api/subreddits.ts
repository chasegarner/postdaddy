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
    getApiEndpoint("reddit/data/subreddit/times"),
    {
      name: subreddit_name,
    }
  );
  return makeApiResponse(response);
}

export interface HighestScoringCreatorData {
  author: string;
  score: number;
}

export interface MostConsistentCreatorData {
  author: string;
  total_posts: number;
}

export interface TopTitleData {
  score: number;
  title: string;
  permalink: string;
  src: string | null;
  author: string;
  nsfw: boolean;
}

export interface WordFrequency {
  word: string;
  frequency: number;
}

export interface GetSubredditInsightsSuccessResponse {
  status: "ready";
  time: {
    data: number[];
  };
  creator: {
    highest_scoring: HighestScoringCreatorData[];
    most_consistent: MostConsistentCreatorData[];
  };
  title: {
    top: TopTitleData[];
    words: WordFrequency[];
    total: number;
  };
}

interface GetSubredditInsightsPendingResponse {
  status: "pending";
}

interface GetSubredditInsightsFailedResponse {
  status: "failed";
  reason: string;
}

export type GetSubredditInsightsResponse =
  | GetSubredditInsightsSuccessResponse
  | GetSubredditInsightsPendingResponse
  | GetSubredditInsightsFailedResponse;

export async function getSubredditData(
  subreddit_name: string
): AsyncApiResponse<GetSubredditInsightsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddit/all"),
    {
      name: subreddit_name,
    }
  );
  return makeApiResponse(response);
}
