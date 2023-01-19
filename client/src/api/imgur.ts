import { runGetRequest } from "../utils";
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

interface GetImgurPostsResponse extends GenericSuccessResponse {
  posts: ImgurPost[];
}

export async function getImgurPosts(
  cursor?: string
): AsyncApiResponse<GetImgurPostsResponse> {
  const response = await runGetRequest(getApiEndpoint("imgur/posts"), {
    cursor,
  });
  return makeApiResponse(response);
}
