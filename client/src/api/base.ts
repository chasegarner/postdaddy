import request from "superagent";
import { NoDataError } from "../utils";

function BASE_ENDPOINT() {
  return MAIN_ENDPOINT_BASE;
}
const DEFAULT_SUCCESS_CODES = new Set([200, 202]);

export interface GenericSuccessResponse {
  status: "succeeded";
}
export type ApiErrorType =
  | string
  | string[]
  | Record<string, string | string[]>;
type SuccessReponse<T> = [true, T, number];
type FailureResponse<E> = [false, E, number];
type ApiResponse<T, E> = SuccessReponse<T> | FailureResponse<E | string>;
export type AsyncApiResponse<T, E = ApiErrorType> = Promise<ApiResponse<T, E>>;

export function getApiEndpoint(suffix: string) {
  return `${BASE_ENDPOINT()}/${suffix}`;
}

export function getAuthEndpoint(suffix: string) {
  return `${AUTH_ENDPOINT_BASE}/${suffix}`;
}

export function getPaymentEndpoint(suffix: string) {
  return `${PAYMENT_ENDPOINT_BASE}/${suffix}`;
}

export function makeApiResponse<T, E = ApiErrorType>(
  response: request.Response | NoDataError,
  successCodes: Set<number> = DEFAULT_SUCCESS_CODES
): ApiResponse<T, E> {
  if (response.status === "no-response") {
    if (response.timeout) {
      return [
        false,
        "Request to the server timed out. Try reloading the page. If the problem persists, contact support.",
        -1,
      ];
    } else {
      return [
        false,
        "Response was not receieved from the server. Check your internet connection.",
        -1,
      ];
    }
  }
  const wasSuccessful = successCodes.has(response.status);
  return [
    wasSuccessful,
    wasSuccessful
      ? response.body
      : response.body["error"] ?? response.body["message"] ?? response.body,
    response.status,
  ];
}
