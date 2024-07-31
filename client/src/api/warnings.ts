import { runGetRequest, runPostRequest } from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

// fileId
export type ContentUsedWarning = {
  type: "global-content-previously-used";
  filename: string | null;
  post_count: number;
};

// fileId
export type ContentPreviouslyScheduledToSubredditWarning = {
  type: "content-previously-scheduled-to-same-subreddit";
  filename: string | null;
};

export type VideoTypeNotSupportedByImgvaultWarning = {
  type: "video-type-not-supported-by-imgvault";
  filename: string;
};

// fileId
export type VideoTooLongForRedgifsWarning = {
  type: "video-too-long-for-redgifs";
  filename: string;
  duration: number;
};

// fileId / account
export type NoRedgifsAccountLinkedToRedditAccountWarning = {
  type: "no-redgifs-account-linked-to-reddit-account";
  filename: string;
};

// date
export type PostScheduledWithin24HoursInTheSameSubredditWarning = {
  type: "post-scheduled-within-24-hours-in-the-same-subreddit";
};

export type PostWarning =
  | ContentUsedWarning
  | ContentPreviouslyScheduledToSubredditWarning
  | VideoTooLongForRedgifsWarning
  | NoRedgifsAccountLinkedToRedditAccountWarning
  | PostScheduledWithin24HoursInTheSameSubredditWarning
  | VideoTypeNotSupportedByImgvaultWarning;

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

export type WarningsPerField = {
  scheduled_date?: PostWarning[];
  file_id?: PostWarning[];
};

export type WarningResults = {
  count: number;
  fields: WarningsPerField;
};

type GetRedditPostWarningsResponse = GenericSuccessResponse & {
  warnings: WarningResults;
};

export async function getRedditPostWarnings(
  fields: WarningContextFields,
): AsyncApiResponse<GetRedditPostWarningsResponse> {
  const requestData: GetRedditPostWarningsRequest = {
    account: fields.account,
    file_id: fields.fileId,
    scheduled_date: fields.scheduledDate,
    subreddit: fields.subreddit,
    existing_post_id: fields.existingPostId,
  };
  const response = await runGetRequest(
    getApiEndpoint("reddit/warnings"),
    requestData,
  );
  return makeApiResponse(response);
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

type GetBulkRedditPostWarningsResponse = GenericSuccessResponse & {
  warnings: Record<string, PostWarning[]>;
};

export async function getBulkRedditPostWarnings(
  fields: BulkWarningContextFields,
): AsyncApiResponse<GetBulkRedditPostWarningsResponse> {
  const requestData: BulkRedditPostWarningsRequest = {
    account: fields.account,
    file_id: fields.fileId,
    posts: fields.posts.map((post) => {
      return { subreddit: post.subreddit, scheduled_date: post.scheduledDate };
    }),
  };
  const response = await runPostRequest(
    getApiEndpoint("reddit/warnings/bulk"),
    requestData,
  );
  return makeApiResponse(response);
}
