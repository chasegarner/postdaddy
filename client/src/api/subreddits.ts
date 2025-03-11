import {
  subredditMediaDataSchema,
  topTitleDataWithAuthorSchema,
  wordFrequencySchema,
} from "@/model/insights";
import { LifecycleStatus } from "@/model/posts";
import {
  redditPostValidationRulesSchema,
  subredditAccessErrorSchema,
} from "@/model/validation";
import {
  ApiResponse,
  makeApiEndpoint,
  makeGetRequest,
  makePutRequest,
} from "@/api/base";
import { z } from "zod";

const successSubredditRulesResponseSchema = z.object({
  available: z.literal(true),
  rules: redditPostValidationRulesSchema,
  display_name: z.string().optional(),
});
const failedSubredditRulesResponseSchema = z.object({
  available: z.literal(false),
  code: subredditAccessErrorSchema,
});

const subredditRulesResponseSchema = z.union([
  successSubredditRulesResponseSchema,
  failedSubredditRulesResponseSchema,
]);
export type SubredditRulesResponse = z.infer<
  typeof subredditRulesResponseSchema
>;

export async function getSubredditRules(
  subredditName: string,
  account: string,
): ApiResponse<SubredditRulesResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/subreddit/${subredditName}/rules`),
    subredditRulesResponseSchema,
    { query: { account } },
  );
}

const condensedBestTimeSchema = z.object({
  h: z.number(),
  m: z.number(),
});
export type CondensedBestTime = z.infer<typeof condensedBestTimeSchema>;

const getSubredditTimesSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  times: z.array(z.array(condensedBestTimeSchema)),
});
const getSubredditTimesPendingResponseSchema = z.object({
  status: z.literal("pending"),
});
const getSubredditTimesFailedResponseSchema = z.object({
  status: z.literal("failed"),
  reason: subredditAccessErrorSchema,
});
const getSubredditTimesUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});

const getSubredditTimesResponseSchema = z.union([
  getSubredditTimesFailedResponseSchema,
  getSubredditTimesPendingResponseSchema,
  getSubredditTimesSuccessResponseSchema,
  getSubredditTimesUnavailableResponseSchema,
]);
export type GetSubredditTimesResponse = z.infer<
  typeof getSubredditTimesResponseSchema
>;

export async function getSubredditBestTimes(
  subredditName: string,
): ApiResponse<GetSubredditTimesResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/data/subreddit/${subredditName}/times`),
    getSubredditTimesResponseSchema,
    {
      query: { localzone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    },
  );
}

const highestScoringCreatorDataSchema = z.object({
  author: z.string(),
  score: z.number(),
  nsfw: z.boolean(),
});
export type HighestScoringCreatorData = z.infer<
  typeof highestScoringCreatorDataSchema
>;

const mostConsistentCreatorDataSchema = z.object({
  author: z.string(),
  total_posts: z.number(),
  nsfw: z.boolean(),
});
export type MostConsistentCreatorData = z.infer<
  typeof mostConsistentCreatorDataSchema
>;

const phraseDataSchema = z.object({
  phrase: z.string(),
  count: z.number(),
});
export type PhraseData = z.infer<typeof phraseDataSchema>;

const phrasesSchema = z.object({
  2: z.array(phraseDataSchema),
  3: z.array(phraseDataSchema),
  4: z.array(phraseDataSchema),
  5: z.array(phraseDataSchema),
});
export type Phrases = z.infer<typeof phrasesSchema>;

const bestTimeSlotSchema = z.object({
  slot: z.number(),
  minute: z.number(),
});
export type BestTimeSlot = z.infer<typeof bestTimeSlotSchema>;

const getSubredditInsightsSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  time: z.object({
    data: z.array(z.number()),
    best: z.array(bestTimeSlotSchema),
  }),
  creator: z.object({
    highest_scoring: z.array(highestScoringCreatorDataSchema),
    most_consistent: z.array(mostConsistentCreatorDataSchema),
  }),
  title: z.object({
    top: z.array(topTitleDataWithAuthorSchema),
    words: z.array(wordFrequencySchema),
    total: z.number(),
    phrases: phrasesSchema,
  }),
});
export type GetSubredditInsightsSuccessResponse = z.infer<
  typeof getSubredditInsightsSuccessResponseSchema
>;
const getSubredditInsightsPendingResponseSchema = z.object({
  status: z.literal("pending"),
});
const getSubredditInsightsFailedResponseSchema = z.object({
  status: z.string(),
  reason: subredditAccessErrorSchema,
});
const getSubredditInsightsUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});
const getSubredditInsightsResponseSchema = z.union([
  getSubredditInsightsFailedResponseSchema,
  getSubredditInsightsPendingResponseSchema,
  getSubredditInsightsSuccessResponseSchema,
  getSubredditInsightsUnavailableResponseSchema,
]);
export type GetSubredditInsightsResponse = z.infer<
  typeof getSubredditInsightsResponseSchema
>;

export async function getSubredditData(
  subredditName: string,
): ApiResponse<GetSubredditInsightsResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/data/subreddit/${subredditName}/all`),
    getSubredditInsightsResponseSchema,
    { query: { period: "year" } },
  );
}

const getSubredditMediaSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  data: z.array(subredditMediaDataSchema),
  next: z.number().optional(),
});
export type GetSubredditMediaSuccessResponse = z.infer<
  typeof getSubredditMediaSuccessResponseSchema
>;
const getSubredditMediaPendingResponseSchema = z.object({
  status: z.literal("pending"),
});
export type GetSubredditMediaPendingResponse = z.infer<
  typeof getSubredditMediaPendingResponseSchema
>;
const getSubredditMediaFailedResponseSchema = z.object({
  status: z.literal("failed"),
  reason: subredditAccessErrorSchema,
});
export type GetSubredditMediaFailedResponse = z.infer<
  typeof getSubredditMediaFailedResponseSchema
>;
const getSubredditMediaUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});
export type GetSubredditMediaUnavailableResponse = z.infer<
  typeof getSubredditMediaUnavailableResponseSchema
>;
const getSubredditMediaResponseSchema = z.union([
  getSubredditMediaFailedResponseSchema,
  getSubredditMediaPendingResponseSchema,
  getSubredditMediaSuccessResponseSchema,
  getSubredditMediaUnavailableResponseSchema,
]);
export type GetSubredditMediaResponse = z.infer<
  typeof getSubredditMediaResponseSchema
>;

export type SubredditPeriod = "month" | "year" | "all";

export async function getSubredditMedia(
  subredditName: string,
  period: SubredditPeriod,
  mediaOnly: boolean,
  pageNumber: number,
  pageSize: number = 25,
): ApiResponse<GetSubredditMediaResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/data/subreddit/${subredditName}/inspiration`),
    getSubredditMediaResponseSchema,
    {
      query: {
        period,
        size: pageSize.toString(),
        page: pageNumber.toString(),
        type: mediaOnly ? "media" : "all",
      },
    },
  );
}

const subredditAttributesSchema = z.object({
  display_name: z.string(),
  nsfw: z.boolean(),
  title: z.string(),
  description: z.string(),
  icon_url: z.string(),
  subscriber_count: z.number(),
  created_date: z.string(),
});
export type SubredditAttributes = z.infer<typeof subredditAttributesSchema>;

const getSubredditAttributesSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  attributes: subredditAttributesSchema,
});
export type GetSubredditAttributesSuccessResponse = z.infer<
  typeof getSubredditAttributesSuccessResponseSchema
>;

const getSubredditAttributesPendingResponseSchema = z.object({
  status: z.literal("pending"),
});

const getSubredditAtrributesFailedResponseSchema = z.object({
  status: z.literal("failed"),
  reason: subredditAccessErrorSchema,
});

const getSubredditAttributesUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});

const getSubredditAttributesResponseSchema = z.union([
  getSubredditAtrributesFailedResponseSchema,
  getSubredditAttributesPendingResponseSchema,
  getSubredditAttributesSuccessResponseSchema,
  getSubredditAttributesUnavailableResponseSchema,
]);
export type GetSubredditAttributesResponse = z.infer<
  typeof getSubredditAttributesResponseSchema
>;

export async function getSubredditAttributes(
  subredditName: string,
): ApiResponse<GetSubredditAttributesResponse> {
  return makeGetRequest(
    makeApiEndpoint(`/reddit/data/subreddit/${subredditName}/attributes`),
    getSubredditAttributesResponseSchema,
  );
}

const subredditItemSchema = z.object({
  name: z.string(),
  icon: z.string().nullable(),
  subs: z.number(),
});
export type SubredditItem = z.infer<typeof subredditItemSchema>;

const getSubredditAutoCompletionsSuccessResponseSchema = z.object({
  status: z.literal("ready"),
  autocomplete: z.array(subredditItemSchema),
});
const getSubredditAutoCompletionsPendingResponseSchema = z.object({
  status: z.literal("pending"),
});
const getSubredditAutoCompletionsUnavailableResponseSchema = z.object({
  status: z.literal("unavailable"),
});
const getSubredditAutoCompletionsFailedResponseSchema = z.object({
  status: z.literal("failed"),
  reason: z.string(),
});
const getSubredditAutoCompletionsResponseSchema = z.union([
  getSubredditAutoCompletionsFailedResponseSchema,
  getSubredditAutoCompletionsPendingResponseSchema,
  getSubredditAutoCompletionsSuccessResponseSchema,
  getSubredditAutoCompletionsUnavailableResponseSchema,
]);
export type GetSubredditAutoCompletionsResponse = z.infer<
  typeof getSubredditAutoCompletionsResponseSchema
>;

export async function getSubredditAutoCompletions(
  query: string,
  nsfw: boolean,
): ApiResponse<GetSubredditAutoCompletionsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/public/reddit/data/subreddit/autocomplete"),
    getSubredditAutoCompletionsResponseSchema,
    {
      query: {
        name: query,
        nsfw: `${nsfw}`,
      },
    },
  );
}

// TODO (WSGI): Move flair definitions to "model/posts.ts"
const textFlairSchema = z.object({
  id: z.string(),
  bg: z.string(),
  c: z.union([z.literal("l"), z.literal("d")]),
  t: z.literal("t"),
  v: z.string(),
  m: z.boolean(),
});

const richTextFlairSchema = z.object({
  id: z.string(),
  bg: z.string(),
  c: z.union([z.literal("l"), z.literal("d")]),
  t: z.literal("rt"),
  v: z.array(z.string()),
  m: z.boolean(),
  f: z.string(),
});

export const linkFlairSchema = z.union([textFlairSchema, richTextFlairSchema]);
export type LinkFlair = z.infer<typeof linkFlairSchema>;

const getSubredditLinkFlairResponseSchema = z.object({
  flair: z.array(linkFlairSchema),
});
type GetSubredditLinkFlairResponse = z.infer<
  typeof getSubredditLinkFlairResponseSchema
>;

// interface FlairLoadingError {
//   type: "unavailable";
// }

// TODO (WSGI): Handle FlairLoadingError
export async function getSubredditLinkFlair(
  account: string,
  subreddit: string,
): ApiResponse<GetSubredditLinkFlairResponse> {
  return makeGetRequest(
    makeApiEndpoint(`/reddit/subreddit/${subreddit}/link-flair`),
    getSubredditLinkFlairResponseSchema,
    { query: { account } },
  );
}

const userSubredditInfoSchema = z.object({
  favorited: z.boolean(),
});

const getUserSubredditInfoResponseSchema = z.object({
  data: userSubredditInfoSchema,
});
export type GetUserSubredditInfoResponse = z.infer<
  typeof getUserSubredditInfoResponseSchema
>;

export async function getUserSubredditInfo(
  subreddit: string,
): ApiResponse<GetUserSubredditInfoResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/subreddit/${subreddit}/info`),
    getUserSubredditInfoResponseSchema,
  );
}

const favoriteSubredditResponseSchema = z.object({
  favorited: z.string(),
});
type FavoriteSubredditResponse = z.infer<
  typeof favoriteSubredditResponseSchema
>;

export async function favoriteSubreddit(
  subreddit: string,
): ApiResponse<FavoriteSubredditResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/subreddits/${subreddit}/favorite`),
    favoriteSubredditResponseSchema,
  );
}

const unfavoriteSubredditResponseSchema = z.object({
  unfavorited: z.string(),
});
type UnfavoriteSubredditResponse = z.infer<
  typeof unfavoriteSubredditResponseSchema
>;

export async function unfavoriteSubreddit(
  subreddit: string,
): ApiResponse<UnfavoriteSubredditResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/subreddits/${subreddit}/unfavorite`),
    unfavoriteSubredditResponseSchema,
  );
}

const autocompleteSubredditsResponseSchema = z.object({
  subreddit: z.array(z.string()),
});
type AutocompleteSubredditsResponse = z.infer<
  typeof autocompleteSubredditsResponseSchema
>;

export async function autocompleteSubreddits(
  query: string,
  status: LifecycleStatus | undefined,
): ApiResponse<AutocompleteSubredditsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/reddit/subreddits/autocomplete"),
    autocompleteSubredditsResponseSchema,
    {
      query: { query, status },
    },
  );
}
