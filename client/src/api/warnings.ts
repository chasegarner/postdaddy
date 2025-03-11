import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeGetRequest,
  makePostRequest,
} from "@/api/base";

// fileId
const contentUsedWarningSchema = z.object({
  type: z.literal("global-content-previously-used"),
  filename: z.string().nullable(),
  post_count: z.number(),
});
export type ContentUsedWarning = z.infer<typeof contentUsedWarningSchema>;

// fileId
const contentPreviouslyScheduledToSubredditWarningSchema = z.object({
  type: z.literal("content-previously-scheduled-to-same-subreddit"),
  filename: z.string().nullable(),
});
export type ContentPreviouslyScheduledToSubredditWarning = z.infer<
  typeof contentPreviouslyScheduledToSubredditWarningSchema
>;

// fileId
const videoTooLongForRedgifsWarningSchema = z.object({
  type: z.literal("video-too-long-for-redgifs"),
  filename: z.string(),
  duration: z.number(),
});
export type VideoTooLongForRedgifsWarning = z.infer<
  typeof videoTooLongForRedgifsWarningSchema
>;

// fileId
const noRedgifsAccountLinkedToRedditAccountWarningSchema = z.object({
  type: z.literal("no-redgifs-account-linked-to-reddit-account"),
  filename: z.string(),
});
export type NoRedgifsAccountLinkedToRedditAccountWarning = z.infer<
  typeof noRedgifsAccountLinkedToRedditAccountWarningSchema
>;

// date
const postScheduledWithin24HoursInTheSameSubredditWarningSchema = z.object({
  type: z.literal("post-scheduled-within-24-hours-in-the-same-subreddit"),
});
export type PostScheduledWithin24HoursInTheSameSubredditWarning = z.infer<
  typeof postScheduledWithin24HoursInTheSameSubredditWarningSchema
>;

const postWarningSchema = z.union([
  contentUsedWarningSchema,
  contentPreviouslyScheduledToSubredditWarningSchema,
  videoTooLongForRedgifsWarningSchema,
  noRedgifsAccountLinkedToRedditAccountWarningSchema,
  postScheduledWithin24HoursInTheSameSubredditWarningSchema,
]);
export type PostWarning = z.infer<typeof postWarningSchema>;

export type PostWarnings = {
  status: "partial";
  type: "warnings";
  warnings: PostWarning[];
};

export type WarningContextFields = {
  account: string | undefined;
  subreddit: string | undefined;
  fileId: string | undefined;
  scheduledDate: string | undefined;
  existingPostId: string | undefined;
};

type GetRedditPostWarningsRequest = {
  account: string | undefined;
  subreddit: string | undefined;
  file_id: string | undefined;
  scheduled_date: string | undefined;
  existing_post_id: string | undefined;
};

const getRedditPostWarningsResponseSchema = z.object({
  warnings: z.array(postWarningSchema),
});
type GetRedditPostWarningsResponse = z.infer<
  typeof getRedditPostWarningsResponseSchema
>;

export async function getRedditPostWarnings(
  fields: WarningContextFields,
): ApiResponse<GetRedditPostWarningsResponse> {
  const requestData: GetRedditPostWarningsRequest = {
    account: fields.account,
    file_id: fields.fileId,
    scheduled_date: fields.scheduledDate,
    subreddit: fields.subreddit,
    existing_post_id: fields.existingPostId,
  };
  return await makeGetRequest(
    makeApiEndpoint("/reddit/warnings"),
    getRedditPostWarningsResponseSchema,
    { query: requestData },
  );
}

export type BulkWarningContextFields = {
  account: string | undefined;
  fileId: string | undefined;
  posts: {
    subreddit: string | undefined;
    scheduledDate: string | undefined;
  }[];
};

type BulkRedditPostWarningsRequest = {
  account: string | undefined;
  file_id: string | undefined;
  posts: {
    subreddit: string | undefined;
    scheduled_date: string | undefined;
  }[];
};

const getBulkRedditPostWarningsResponseSchema = z.object({
  warnings: z.record(z.array(postWarningSchema)),
});
type GetBulkRedditPostWarningsResponse = z.infer<
  typeof getBulkRedditPostWarningsResponseSchema
>;

export async function getBulkRedditPostWarnings(
  fields: BulkWarningContextFields,
): ApiResponse<GetBulkRedditPostWarningsResponse> {
  const requestData: BulkRedditPostWarningsRequest = {
    account: fields.account,
    file_id: fields.fileId,
    posts: fields.posts.map((post) => {
      return { subreddit: post.subreddit, scheduled_date: post.scheduledDate };
    }),
  };
  return await makePostRequest(
    makeApiEndpoint("/reddit/warnings/bulk"),
    getBulkRedditPostWarningsResponseSchema,
    { json: requestData },
  );
}
