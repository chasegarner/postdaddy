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

export interface AllPostAnalytics {}

interface GetAllPostAnalyticsResponse extends GenericSuccessResponse {
  analytics: AllPostAnalytics;
}

export async function getAllPostAnalytics(): AsyncApiResponse<GetAllPostAnalyticsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/posts/analytics"),
    {
      localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }
  );
  return makeApiResponse(response);
}
