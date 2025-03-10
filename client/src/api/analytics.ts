import { z } from "zod";
import { ApiResponse, makeApiEndpoint, makeGetRequest } from "@/api/base";

export interface DateRange {
  startDate: string;
  endDate: string;
}

const baseAnalyticsSchema = z.object({
  posts: z.number(),
  score: z.number(),
  comments: z.number(),
});
export type BaseAnalytics = z.infer<typeof baseAnalyticsSchema>;

const allPostAnalyticsSchema = z.object({
  summary: baseAnalyticsSchema,
  time: z.object({
    aggregate: z.literal("daily"),
    data: z.record(baseAnalyticsSchema),
  }),
  // per_account: Record<string, BaseAnalytics>;
  // per_subreddit: Record<string, BaseAnalytics>;
});
export type AllPostAnalytics = z.infer<typeof allPostAnalyticsSchema>;

const getAllPostAnalyticsResponseSchema = z.object({
  analytics: allPostAnalyticsSchema,
  filters: z.object({
    account: z.array(z.string()),
  }),
});
type GetAllPostAnalyticsResponse = z.infer<
  typeof getAllPostAnalyticsResponseSchema
>;

export interface AnalyticsFilters {
  range: DateRange;
  accounts?: string[];
  subreddits?: string[];
}

export async function getAllPostAnalytics(
  filters: AnalyticsFilters,
): ApiResponse<GetAllPostAnalyticsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/reddit/posts/analytics"),
    getAllPostAnalyticsResponseSchema,
    {
      query: {
        localzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        start_date: filters.range?.startDate,
        end_date: filters.range?.endDate,
        accounts: filters.accounts,
        subreddits: filters.subreddits,
      },
    },
  );
}
