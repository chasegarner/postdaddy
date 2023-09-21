import { ThirdPartyUploadProvider } from "../model/app-context";
import { runDeleteRequest, runGetRequest } from "../client";
import {
  GeneralApiErrorType,
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface GetUploadedContentDataResponse extends GenericSuccessResponse {
  info: {
    linked_post_count: number;
    deleted: boolean;
  };
}

export interface GetUploadedContentDataNotFoundError {
  status: "not-found";
  info: null;
}

export async function getUploadedContentData(
  service: ThirdPartyUploadProvider,
  url: string,
  postId: string,
  username?: string,
): AsyncApiResponse<
  GetUploadedContentDataResponse,
  GeneralApiErrorType | GetUploadedContentDataNotFoundError
> {
  const response = await runGetRequest(getApiEndpoint("upload/data"), {
    service,
    url,
    username,
    post: postId,
  });
  return makeApiResponse(response);
}

interface DeleteUploadedContentResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteUploadedContent(
  service: ThirdPartyUploadProvider,
  url: string,
  postId: string,
  username?: string,
): AsyncApiResponse<DeleteUploadedContentResponse> {
  const response = await runDeleteRequest(getApiEndpoint("upload/delete"), {
    service,
    url,
    username,
    post: postId,
  });
  return makeApiResponse(response);
}
