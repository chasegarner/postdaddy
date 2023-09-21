import request from "superagent";
import { NoDataError } from "../client";

function getBaseEndpoint() {
  return MAIN_ENDPOINT_BASE;
}
const DEFAULT_SUCCESS_CODES = new Set([200, 202]);

export interface GenericSuccessResponse {
  status: "success";
}
export interface GenericErrorResponse {
  status: "error";
  error: string;
}
export interface ValidationErrorResponse {
  status: "error";
  type: "validation";
  error: Record<string, string | string[]>;
}
export type ApiErrorType = string | string[] | GenericErrorResponse;
type SuccessReponse<T> = [true, T, number];
type FailureResponse<E> = [false, E, number];
type ApiResponse<T, E> = SuccessReponse<T> | FailureResponse<E | string>;
export type AsyncApiResponse<T, E = ApiErrorType> = Promise<ApiResponse<T, E>>;

export function getApiEndpoint(suffix: string) {
  return `${getBaseEndpoint()}/${suffix}`;
}

export function getAuthEndpoint(suffix: string) {
  return `${AUTH_ENDPOINT_BASE}/${suffix}`;
}

export function makeApiResponse<T, E = ApiErrorType>(
  response: request.Response | NoDataError,
  successCodes: Set<number> = DEFAULT_SUCCESS_CODES,
): ApiResponse<T, E> {
  if (response.status === "no-response") {
    if (response.timeout) {
      return [
        false,
        "Request to the server timed out. Try reloading the page. If the problem persists, contact support.",
        -1,
      ];
    }
    return [
      false,
      "Response was not receieved from the server. Check your internet connection.",
      -1,
    ];
  }
  const wasSuccessful = successCodes.has(response.status);

  return [wasSuccessful, response.body, response.status];
}

export function getApiErrorMessage(error: ApiErrorType) {
  let description: string;
  if (typeof error === "string") {
    return error;
  } else if (Array.isArray(error)) {
    return error.join("\n");
  } else if ("type" in error) {
    return "An unexpected error occurred.";
  }
  return (description = error.error);
}
