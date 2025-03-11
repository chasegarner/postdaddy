import {
  DeletionOptions,
  PostRequestContent,
  postRowSchema,
  PostStatus,
} from "@/model/posts";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
} from "@/api/base";
import { makeVeryShortFormatDate } from "@/utilities/date";
import { ApplicationData } from "./context";
import { TypedApiErrorType } from "./error";
import { PostWarnings } from "./warnings";
import { z } from "zod";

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

const createStandalonePostResponseSchema = z.object({
  created: z.string(),
});
export type CreateStandalonePostResponse = z.infer<
  typeof createStandalonePostResponseSchema
>;

export async function createStandalonePost(
  payload: CreateStandalonePostPayload,
): ApiResponse<CreateStandalonePostResponse, TypedApiErrorOrWarningType> {
  return await makePostRequest(
    makeApiEndpoint("/reddit/posts"),
    createStandalonePostResponseSchema,
    {
      json: payload,
    },
  );
}

const editStandalonePostResponseSchema = z.object({
  updated: z.string(),
});
export type EditStandalonePostResponse = z.infer<
  typeof editStandalonePostResponseSchema
>;

export async function editStandalonePost(
  id: string,
  payload: CreateStandalonePostPayload,
): ApiResponse<EditStandalonePostResponse, TypedApiErrorOrWarningType> {
  return await makePutRequest(
    makeApiEndpoint(`/reddit/posts/${id}`),
    editStandalonePostResponseSchema,
    { json: payload },
  );
}

const getPostResponseSchema = z.object({
  post: postRowSchema,
});
type GetPostResponse = z.infer<typeof getPostResponseSchema>;

export async function getPost(postId: string): ApiResponse<GetPostResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/posts/${postId}`),
    getPostResponseSchema,
  );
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

const getPostsResponseSchema = z.object({
  posts: z.array(postRowSchema),
  cursor: z.string().nullable(),
});
type GetPostsResponse = z.infer<typeof getPostsResponseSchema>;

export async function getPosts(
  args: GetPostsRequestArguments,
): ApiResponse<GetPostsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/reddit/posts"),
    getPostsResponseSchema,
    { query: args as any },
  );
}

const deleteScheduledPostResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteScheduledPostResponse = z.infer<
  typeof deleteScheduledPostResponseSchema
>;

export async function deletePost(
  postId: string,
): ApiResponse<DeleteScheduledPostResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/reddit/posts/${postId}`),
    deleteScheduledPostResponseSchema,
  );
}

const deleteScheduledPostsResponseSchema = z.object({
  status: z.literal("enqueued"),
});
type DeleteScheduledPostsResponse = z.infer<
  typeof deleteScheduledPostsResponseSchema
>;

export async function deleteAllScheduledPosts(): ApiResponse<DeleteScheduledPostsResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint("/reddit/posts/all"),
    deleteScheduledPostsResponseSchema,
  );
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
  applicationData: ApplicationData,
  error: SubscriptionPostLimitError,
) {
  const timezone = applicationData.user.settings.timezone ?? undefined;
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
  _applicationContext: ApplicationData,
  error: TimeslotInUseForAccountError,
) {
  return `You have already submitted a post in this timeslot with Reddit account u/${error.error.account}. Please select another date or time.`;
}

export type PostErrorType =
  | SubscriptionPostLimitError
  | TimeslotInUseForAccountError;
export const postErrorStringBuilders: Record<
  PostErrorType["type"],
  (applicationData: ApplicationData, error: any) => string
> = {
  "post-limit-exceeded": buildSubscriptionPostLimitErrorString,
  "timeslot-in-use-for-account": buildTimeslotInUseForAccountErrorString,
};
