import { runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface GetContentUploadUrlParametersResponse extends GenericSuccessResponse {
  params: {
    expire: number;
    signature: string;
  };
}

export async function getContentUploadUrlParameters(): AsyncApiResponse<GetContentUploadUrlParametersResponse> {
  const response = await runGetRequest(
    getApiEndpoint("content/upload/get-link")
  );
  return makeApiResponse(response);
}
