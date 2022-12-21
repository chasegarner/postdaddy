import { runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface SignedUploadParameters {
  expire: number;
  signature: string;
  token: string;
}

interface GetContentUploadUrlParametersResponse extends GenericSuccessResponse {
  params: SignedUploadParameters;
}

export async function getContentUploadUrlParameters(): AsyncApiResponse<GetContentUploadUrlParametersResponse> {
  const response = await runGetRequest(
    getApiEndpoint("content/upload/get-link")
  );
  return makeApiResponse(response);
}

interface ContentFile {
  id: string;
}

interface GetAllContentResponse {
  files: ContentFile[];
  cursor: string;
}

export async function getAllContent(): AsyncApiResponse<GetAllContentResponse> {
  const response = await runGetRequest(getApiEndpoint("content/all"));
  return makeApiResponse(response);
}
