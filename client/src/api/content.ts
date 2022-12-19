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
