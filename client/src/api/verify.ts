import { runPostRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export async function resendVerificationEmail(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(
    getApiEndpoint("user/email/resend-verify"),
  );
  return makeApiResponse(response);
}
