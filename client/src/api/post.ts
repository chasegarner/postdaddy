import { DeletionOptions, PostRow } from "../model/posts";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface CreateStandalonePostPayload {
  account: string;
  scheduled_date: string;
  // TODO: PostContent groups the body content with the type of content, and the API does not. Standardize this.
  content: any; // PostContent;
  deletion_options: DeletionOptions | undefined;
}

interface CreateStandalonePostResponse extends GenericSuccessResponse {
  created: string;
}

export async function createStandalonePost(
  payload: CreateStandalonePostPayload
): AsyncApiResponse<CreateStandalonePostResponse> {
  const response = await runPostRequest(
    getApiEndpoint("reddit/posts"),
    payload
  );
  return makeApiResponse(response);
}

interface EditStandalonePostResponse extends GenericSuccessResponse {
  updated: string;
}

export async function editStandalonePost(
  id: string,
  payload: CreateStandalonePostPayload
): AsyncApiResponse<EditStandalonePostResponse> {
  const response = await runPutRequest(
    getApiEndpoint("reddit/posts"),
    payload,
    { id }
  );
  return makeApiResponse(response);
}

interface DeleteScheduledPostResponse extends GenericSuccessResponse {
  deleted: string;
}

interface DeleteScheduledPostsResponse {
  status: "enqueued";
}

interface GetPostsResponse extends GenericSuccessResponse {
  post: PostRow;
}

export async function getPost(
  postId: string
): AsyncApiResponse<GetPostsResponse> {
  const response = await runGetRequest(getApiEndpoint("reddit/posts"), {
    id: postId,
  });
  return makeApiResponse(response);
}

export async function deletePost(
  postId: string
): AsyncApiResponse<DeleteScheduledPostResponse> {
  const response = await runDeleteRequest(getApiEndpoint("reddit/posts"), {
    id: postId,
  });
  return makeApiResponse(response);
}

export async function deleteScheduledPosts(): AsyncApiResponse<DeleteScheduledPostsResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("reddit/posts/all"),
    {}
  );
  return makeApiResponse(response);
}
