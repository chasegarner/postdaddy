import {
  DeletionOptions,
  PostRequestContent,
  PostRow,
  PostStatus,
} from "../model/posts";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";
import { makeVeryShortFormatDate } from "../utilities/date";
import { ApplicationContext } from "./context";
import { TypedApiErrorType } from "./error";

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

export type TypedApiErrorOrWarningType = TypedApiErrorType | PostWarnings;

export interface CreateStandalonePostPayload {
  account: string;
  scheduled_date: string;
  // TODO: PostContent groups the body content with the type of content, and the API does not. Standardize this.
  content: PostRequestContent;
  deletion_options: DeletionOptions | undefined;
  guardrails?: boolean;
  bypass_warnings?: boolean;
}

export interface CreateStandalonePostResponse extends GenericSuccessResponse {
  created: string;
}

export async function createStandalonePost(
  payload: CreateStandalonePostPayload,
): AsyncApiResponse<CreateStandalonePostResponse, TypedApiErrorOrWarningType> {
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts"),
    payload,
  );
  return makeApiResponse(response);
}

export interface EditStandalonePostResponse extends GenericSuccessResponse {
  updated: string;
}

export async function editStandalonePost(
  id: string,
  payload: CreateStandalonePostPayload,
): AsyncApiResponse<EditStandalonePostResponse, TypedApiErrorOrWarningType> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/posts"),
    payload,
    { id },
  );
  return makeApiResponse(response);
}

interface DeleteScheduledPostResponse extends GenericSuccessResponse {
  deleted: string;
}

interface DeleteScheduledPostsResponse {
  status: "enqueued";
}

interface GetPostResponse extends GenericSuccessResponse {
  post: PostRow;
}

export async function getPost(
  postId: string,
): AsyncApiResponse<GetPostResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/posts"), {
    id: postId,
  });
  return makeApiResponse(response);
}

interface GetPostsFirstRequestArguments {
  all?: "true" | "false";
  order?: "acending" | "descending";
  status?: PostStatus;
  accounts?: string[];
  subreddits?: string[];
}

interface GetPostsSubsequentRequestArguments {
  cursor: string;
}

export type GetPostsRequestArguments =
  | GetPostsFirstRequestArguments
  | GetPostsSubsequentRequestArguments;

export interface GetPostsResponse extends GenericSuccessResponse {
  posts: PostRow[];
  cursor: string | null;
}

export async function getPosts(
  args: GetPostsRequestArguments,
): AsyncApiResponse<GetPostsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/posts"),
    args as any,
  );
  return makeApiResponse(response);
}

export async function deletePost(
  postId: string,
): AsyncApiResponse<DeleteScheduledPostResponse> {
  const response = await runDeleteRequest(getApiEndpoint("reddit/posts"), {
    id: postId,
  });
  return makeApiResponse(response);
}

export async function deleteAllScheduledPosts(): AsyncApiResponse<DeleteScheduledPostsResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/posts/all"),
    {},
  );
  return makeApiResponse(response);
}

export interface SubscriptionPostLimitError {
  status: "error";
  type: "post-limit-exceeded";
  error: {
    date_range: {
      start: string;
      end: string;
    };
    limit: number;
  };
}

export interface TimeslotInUseForAccountError {
  status: "error";
  type: "timeslot-in-use-for-account";
  error: {
    account: string;
    post_count: number;
  };
}

function buildSubscriptionPostLimitErrorString(
  applicationContext: ApplicationContext,
  error: SubscriptionPostLimitError,
) {
  const timezone = applicationContext.user.settings.timezone ?? undefined;
  return `You've hit your post limit of ${error.error.limit.toLocaleString()} for the selected period (${makeVeryShortFormatDate(
    error.error.date_range.start,
    timezone,
    true,
  )} - ${makeVeryShortFormatDate(
    error.error.date_range.end,
    timezone,
    true,
  )}). Upgrade your subscription to post more often.`;
}

function buildTimeslotInUseForAccountErrorString(
  _applicationContext: ApplicationContext,
  error: TimeslotInUseForAccountError,
) {
  return `You have already submitted a post in this timeslot with Reddit account u/${error.error.account}. Please select another date or time.`;
}

export type PostErrorType =
  | SubscriptionPostLimitError
  | TimeslotInUseForAccountError;
export const postErrorStringBuilders: Record<
  PostErrorType["type"],
  (applicationContext: ApplicationContext, error: any) => string
> = {
  "post-limit-exceeded": buildSubscriptionPostLimitErrorString,
  "timeslot-in-use-for-account": buildTimeslotInUseForAccountErrorString,
};
