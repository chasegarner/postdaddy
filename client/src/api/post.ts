import {
  DeletionOptions,
  PostRequestContent,
  PostRow,
  PostStatus,
} from "@/model/posts";
import { runDeleteRequest, runGetRequest } from "@/client";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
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

interface DeleteScheduledPostsResponse {
  status: "enqueued";
}

interface GetPostResponse extends GenericSuccessResponse {
  post: PostRow;
}

export async function getPost(postId: string): ApiResponse<GetPostResponse> {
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
): ApiResponse<GetPostsResponse> {
  const response = await runGetRequest(
    getApiEndpoint("reddit/posts"),
    args as any,
  );
  return makeApiResponse(response);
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

export async function deleteAllScheduledPosts(): ApiResponse<DeleteScheduledPostsResponse> {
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
