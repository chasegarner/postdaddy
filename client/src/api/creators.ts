import {
  TopTitleData,
  TopTitleDataWithAuthor,
  WordFrequency,
} from "../model/insights";
import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

interface CountBySubreddit {
  subreddit: string;
  count: number;
}

interface CommentInfo {
  body: string;
  permalink: string;
  score: number;
  on_nsfw_post: boolean;
  response_count: number;
}

interface ContentTypeInfo<T> {
  by_subreddit: CountBySubreddit[];
  time: number[];
  words: WordFrequency[];
  top: T[];
  total: number;
  last_updated: string;
}

export interface GetCreatorInsightsSuccessResponse {
  status: "ready";
  // comments: ContentTypeInfo<CommentInfo>;
  comments: ContentTypeInfo<TopTitleDataWithAuthor>;
  posts: ContentTypeInfo<TopTitleDataWithAuthor>;
}

interface GetCreatorInsightsPendingResponse {
  status: "pending";
}

interface GetCreatorInsightsFailedResponse {
  status: "failed";
  reason: string;
}

interface GetCreatorInsightsUnavailableResponse {
  status: "unavailable";
}

export type GetCreatorInsightsResponse =
  | GetCreatorInsightsSuccessResponse
  | GetCreatorInsightsPendingResponse
  | GetCreatorInsightsFailedResponse
  | GetCreatorInsightsUnavailableResponse;

export async function getCreatorData(
  username: string,
): AsyncApiResponse<GetCreatorInsightsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/redditor/all"),
    {
      user: username,
    },
  );
  return makeApiResponse(response);
}
