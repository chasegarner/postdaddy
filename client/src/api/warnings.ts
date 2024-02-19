import { runGetRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export type ContentUsedWarning = {
  type: "global-content-previously-used";
  filename: string | null;
  post_count: number;
};

export type ContentPreviouslyScheduledToSubredditWarning = {
  type: "content-previously-scheduled-to-same-subreddit";
  filename: string | null;
};

export type VideoTooLongForRedgifsWarning = {
  type: "video-too-long-for-redgifs";
  filename: string;
  duration: number;
};

export type NoRedgifsAccountLinkedToRedditAccountWarning = {
  type: "no-redgifs-account-linked-to-reddit-account";
  filename: string;
};

export type PostScheduledWithin24HoursInTheSameSubredditWarning = {
  type: "post-scheduled-within-24-hours-in-the-same-subreddit";
};

export type PostWarning =
  | ContentUsedWarning
  | ContentPreviouslyScheduledToSubredditWarning
  | VideoTooLongForRedgifsWarning
  | NoRedgifsAccountLinkedToRedditAccountWarning
  | PostScheduledWithin24HoursInTheSameSubredditWarning;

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
};

type GetRedditPostWarningsResponse = GenericSuccessResponse & {
  warnings: PostWarning[];
};

export async function getRedditPostWarnings(
  fields: WarningContextFields,
): AsyncApiResponse<GetRedditPostWarningsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/warnings"),
    fields as any,
  );
  return makeApiResponse(response);
}
