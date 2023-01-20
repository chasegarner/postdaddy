import { runDeleteRequest, runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface ImgurPost {
  link: string;
  posted_as: string;
}

export interface GetImgurPostsResponse extends GenericSuccessResponse {
  posts: {
    records: ImgurPost[];
    cursor: string | null;
  };
}

export async function getImgurPosts(
  cursor?: string
): AsyncApiResponse<GetImgurPostsResponse> {
  const response = await runGetRequest(getApiEndpoint("imgur/posts"), {
    cursor,
  });
  return makeApiResponse(response);
}

interface DeleteImgurPostResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteImgurPost(
  link: string
): AsyncApiResponse<DeleteImgurPostResponse> {
  const response = await runDeleteRequest(getApiEndpoint("imgur/posts"), {
    link,
  });
  return makeApiResponse(response);
}
