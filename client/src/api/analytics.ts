import { runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface BaseAnalytics {
  posts: number;
  score: number;
  comments: number;
}

export interface AllPostAnalytics {
  summary: BaseAnalytics;
  time: {
    aggregate: "daily";
    data: Record<string, BaseAnalytics>;
  };
  // per_account: Record<string, BaseAnalytics>;
  // per_subreddit: Record<string, BaseAnalytics>;
}

interface GetAllPostAnalyticsResponse extends GenericSuccessResponse {
  analytics: AllPostAnalytics;
  filters: {
    account: string[];
    subreddit: string[];
  };
}

export interface AnalyticsFilters {
  range: DateRange;
  accounts?: string[];
  subreddits?: string[];
}

export async function getAllPostAnalytics(
  filters: AnalyticsFilters
): AsyncApiResponse<GetAllPostAnalyticsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/posts/analytics"),
    {
      localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      start_date: filters.range?.startDate,
      end_date: filters.range?.endDate,
      accounts: filters.accounts,
      subreddits: filters.subreddits,
    }
  );
  return makeApiResponse(response);
}
