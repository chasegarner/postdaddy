import { ThirdPartyUploadProvider } from "../model/app-context";
import { runDeleteRequest, runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface GetUploadedContentDataResponse extends GenericSuccessResponse {
  info: {
    linked_post_count: number;
    deleted: boolean;
  } | null;
}

export async function getUploadedContentData(
  service: ThirdPartyUploadProvider,
  url: string,
  username?: string
): AsyncApiResponse<GetUploadedContentDataResponse> {
  const response = await runGetRequest(getApiEndpoint("upload/data"), {
    service,
    url,
    username,
  });
  return makeApiResponse(response);
}

interface DeleteUploadedContentResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteUploadedContent(
  service: ThirdPartyUploadProvider,
  url: string,
  username?: string
): AsyncApiResponse<DeleteUploadedContentResponse> {
  const response = await runDeleteRequest("upload/delete", {
    service,
    url,
    username,
  });
  return makeApiResponse(response);
}
