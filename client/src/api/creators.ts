import { z } from "zod";
import {
  topTitleDataWithAuthorSchema,
  wordFrequencySchema,
} from "@/model/insights";
import { ApiResponse, makeApiEndpoint, makeGetRequest } from "@/api/base";

const countBySubredditSchema = z.object({
  subreddit: z.string(),
  count: z.number(),
});

const contentTypeInfoSchema = z.object({
  by_subreddit: z.array(countBySubredditSchema),
  time: z.array(z.number()),
  words: z.array(wordFrequencySchema),
  top: z.array(topTitleDataWithAuthorSchema),
  total: z.number(),
  last_updated: z.string(),
});

const getCreatorInsightsSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  comments: contentTypeInfoSchema,
  posts: contentTypeInfoSchema,
});

const getCreatorInsightsPendingResponseSchema = z.object({
  status: z.literal("pending"),
});

const getCreatorInsightsFailedResponseSchema = z.object({
  status: z.literal("failed"),
  reason: z.string(),
});

const getCreatorInsightsUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});

const getCreatorInsightsResponseSchema = z.union([
  getCreatorInsightsFailedResponseSchema,
  getCreatorInsightsPendingResponseSchema,
  getCreatorInsightsSuccessResponseSchema,
  getCreatorInsightsUnavailableResponseSchema,
]);
export type GetCreatorInsightsResponse = z.infer<
  typeof getCreatorInsightsResponseSchema
>;

export async function getCreatorData(
  username: string,
): ApiResponse<GetCreatorInsightsResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/data/redditor/${username}/all`),
    getCreatorInsightsResponseSchema,
  );
}
