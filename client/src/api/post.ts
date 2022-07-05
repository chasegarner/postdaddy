import { PostRow } from "../model/posts";
import { runDeleteRequest, runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface DeleteScheduledPostResponse extends GenericSuccessResponse {
  deleted: string;
}

interface DeleteScheduledPostsResponse {
  status: "enqueued";
}

export async function getPost(postId: string): AsyncApiResponse<PostRow> {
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
