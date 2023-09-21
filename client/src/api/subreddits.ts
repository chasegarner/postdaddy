import {
  SubredditMediaData,
  TopTitleDataWithAuthor,
  WordFrequency,
} from "../model/insights";
import { LifecycleStatus } from "../model/posts";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "../model/validation";
import { runGetRequest, runPutRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface SuccessSubredditRulesResponse {
  available: true;
  rules: RedditPostValidationRules;
  display_name?: string;
}

interface FailedSubredditRulesResponse {
  available: false;
  code: SubredditAccessError;
}

export type SubredditRulesResponse =
  | SuccessSubredditRulesResponse
  | FailedSubredditRulesResponse;

export async function getSubredditRules(
  subredditName: string,
  account: string,
): AsyncApiResponse<SubredditRulesResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/subreddit/rules"),
    {
      account,
      subreddit: subredditName,
    },
  );
  return makeApiResponse(response);
}

export interface CondensedBestTime {
  h: number;
  m: number;
}

interface GetSubredditTimesSuccessResponse {
  status: "ready";
  times: CondensedBestTime[][];
}

interface GetSubredditTimesPendingResponse {
  status: "pending";
}

interface GetSubredditTimesFailedResponse {
  status: "failed";
  reason: SubredditAccessError;
}

interface GetSubredditTimesUnavailableResponse {
  status: "unavailable";
}

export type GetSubredditTimesResponse =
  | GetSubredditTimesSuccessResponse
  | GetSubredditTimesPendingResponse
  | GetSubredditTimesFailedResponse
  | GetSubredditTimesUnavailableResponse;

export async function getSubredditBestTimes(
  subreddit_name: string,
): AsyncApiResponse<GetSubredditTimesResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddit/times"),
    {
      name: subreddit_name,
      localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  );
  return makeApiResponse(response, new Set([200, 202]));
}

export interface HighestScoringCreatorData {
  author: string;
  score: number;
  nsfw: boolean;
}

export interface MostConsistentCreatorData {
  author: string;
  total_posts: number;
  nsfw: boolean;
}

export interface PhraseData {
  phrase: string;
  count: number;
}

export interface Phrases {
  2: PhraseData[];
  3: PhraseData[];
  4: PhraseData[];
  5: PhraseData[];
}

export interface BestTimeSlot {
  slot: number;
  minute: number;
}

export interface GetSubredditInsightsSuccessResponse {
  status: "ready";
  time: {
    data: number[];
    best: BestTimeSlot[];
  };
  creator: {
    highest_scoring: HighestScoringCreatorData[];
    most_consistent: MostConsistentCreatorData[];
  };
  title: {
    top: TopTitleDataWithAuthor[];
    words: WordFrequency[];
    total: number;
    phrases: Phrases;
  };
}

interface GetSubredditInsightsPendingResponse {
  status: "pending";
}

interface GetSubredditInsightsFailedResponse {
  status: "failed";
  reason: SubredditAccessError;
}

interface GetSubredditInsightsUnavailableResponse {
  status: "unavailable";
}

export type GetSubredditInsightsResponse =
  | GetSubredditInsightsSuccessResponse
  | GetSubredditInsightsPendingResponse
  | GetSubredditInsightsFailedResponse
  | GetSubredditInsightsUnavailableResponse;

export async function getSubredditData(
  subreddit_name: string,
): AsyncApiResponse<GetSubredditInsightsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddit/all"),
    {
      name: subreddit_name,
      period: "year",
    },
  );
  return makeApiResponse(response);
}

export interface GetSubredditMediaSuccessResponse {
  status: "ready";
  data: SubredditMediaData[];
  next?: number;
}

export interface GetSubredditMediaPendingResponse {
  status: "pending";
}

export interface GetSubredditMediaFailedResponse {
  status: "failed";
  reason: SubredditAccessError;
}

export interface GetSubredditMediaUnavailableResponse {
  status: "unavailable";
}

export type GetSubredditMediaResponse =
  | GetSubredditMediaSuccessResponse
  | GetSubredditMediaPendingResponse
  | GetSubredditMediaFailedResponse
  | GetSubredditMediaUnavailableResponse;

export type SubredditPeriod = "month" | "year" | "all";

export async function getSubredditMedia(
  subredditName: string,
  period: SubredditPeriod,
  mediaOnly: boolean,
  pageNumber: number,
  pageSize: number = 25,
): AsyncApiResponse<GetSubredditMediaResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddit/inspiration"),
    {
      name: subredditName,
      period,
      size: pageSize.toString(),
      page: pageNumber.toString(),
      type: mediaOnly ? "media" : "all",
    },
  );
  return makeApiResponse(response);
}

export interface SubredditAttributes {
  display_name: string;
  nsfw: boolean;
  title: string;
  description: string;
  icon_url: string;
  subscriber_count: number;
  created_date: string;
}

export interface GetSubredditAttributesSuccessResponse {
  status: "ready";
  attributes: SubredditAttributes;
}

interface GetSubredditAttributesPendingResponse {
  status: "pending";
}

interface GetSubredditAtrributesFailedResponse {
  status: "failed";
  reason: SubredditAccessError;
}

interface GetSubredditAttributesUnavailableResponse {
  status: "unavailable";
}

export type GetSubredditAttributesResponse =
  | GetSubredditAttributesSuccessResponse
  | GetSubredditAttributesPendingResponse
  | GetSubredditAtrributesFailedResponse
  | GetSubredditAttributesUnavailableResponse;

export async function getSubredditAttributes(
  subredditName: string,
): AsyncApiResponse<GetSubredditAttributesResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/data/subreddit/attributes"),
    {
      name: subredditName,
    },
  );
  return makeApiResponse(response);
}

export interface SubredditItem {
  name: string;
  icon: string | null;
  subs: number;
}

interface GetSubredditAutoCompletionsSuccessResponse {
  status: "ready";
  autocomplete: SubredditItem[];
}

interface GetSubredditAutoCompletionsPendingResponse {
  status: "pending";
}

interface GetSubredditAutoCompletionsUnavailableResponse {
  status: "unavailable";
}

interface GetSubredditAutoCompletionsFailedResponse {
  status: "failed";
  reason: string;
}

export type GetSubredditAutoCompletionsResponse =
  | GetSubredditAutoCompletionsSuccessResponse
  | GetSubredditAutoCompletionsPendingResponse
  | GetSubredditAutoCompletionsUnavailableResponse
  | GetSubredditAutoCompletionsFailedResponse;

export async function getSubredditAutoCompletions(
  query: string,
  nsfw: boolean,
): AsyncApiResponse<GetSubredditAutoCompletionsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("public/reddit/data/subreddit/autocomplete"),
    {
      name: query,
      nsfw: `${nsfw}`,
    },
  );
  return makeApiResponse(response);
}

interface TextFlair {
  id: string;
  bg: string;
  c: "l" | "d";
  t: "t";
  v: string;
  m: boolean;
}

interface RichTextFlair {
  id: string;
  bg: string;
  c: "l" | "d";
  t: "rt";
  v: string[];
  m: boolean;
  f: string;
}

export type LinkFlair = TextFlair | RichTextFlair;

interface GetSubredditLinkFlairResponse extends GenericSuccessResponse {
  flair: LinkFlair[];
}

interface FlairLoadingError {
  type: "unavailable";
}

export async function getSubredditLinkFlair(
  account: string,
  subreddit: string,
): AsyncApiResponse<GetSubredditLinkFlairResponse, FlairLoadingError> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/subreddit/link-flair"),
    {
      account,
      subreddit,
    },
  );
  return makeApiResponse(response);
}

interface UserSubredditInfo {
  favorited: boolean;
}

export interface GetUserSubredditInfoResponse extends GenericSuccessResponse {
  data: UserSubredditInfo;
}

export async function getUserSubredditInfo(
  subreddit: string,
): AsyncApiResponse<GetUserSubredditInfoResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/subreddits/info"),
    { name: subreddit },
  );
  return makeApiResponse(response);
}

interface FavoriteSubredditResponse extends GenericSuccessResponse {
  favorited: string;
}

export async function favoriteSubreddit(
  subreddit: string,
): AsyncApiResponse<FavoriteSubredditResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/subreddits/favorite"),
    { name: subreddit },
  );
  return makeApiResponse(response);
}

interface UnfavoriteSubredditResponse extends GenericSuccessResponse {
  unfavorited: string;
}

export async function unfavoriteSubreddit(
  subreddit: string,
): AsyncApiResponse<UnfavoriteSubredditResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/subreddits/unfavorite"),
    { name: subreddit },
  );
  return makeApiResponse(response);
}

interface AutocompleteSubredditsResponse extends GenericSuccessResponse {
  subreddit: string[];
}

export async function autocompleteSubreddits(
  query: string,
  status: LifecycleStatus | undefined,
): AsyncApiResponse<AutocompleteSubredditsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/subreddits/autocomplete"),
    {
      query,
      status,
    },
  );
  return makeApiResponse(response);
}
