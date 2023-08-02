import { MAIN_ENDPOINT_BASE } from "./config";

export interface GenericSuccessResponse {
  status: "success";
}
interface GenericErrorResponse {
  status: "error";
  error: string;
}

type ApiError = string | string[] | GenericErrorResponse;
type SuccessReponse<T> = [true, T];
type FailureResponse = [false, ApiError];
type ApiResponse<T> = SuccessReponse<T> | FailureResponse;

export function getApiEndpoint(suffix: string) {
  return `${MAIN_ENDPOINT_BASE}/${suffix}`;
}

export async function runMainApiRequest<T extends GenericSuccessResponse>(
  request: Promise<Response>,
): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await request;
  } catch (e: any) {
    return [false, "fetch"];
  }

  const data: T | ApiError = await response.json();

  if (
    typeof data === "object" &&
    !Array.isArray(data) &&
    data.status === "success"
  ) {
    return [true, data];
  }

  return [false, data];
}
