import { runPostRequest, runPutRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export async function updateUserName(
  name: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("user/name"), {
    name,
  });
  return makeApiResponse(response);
}

export async function updateEmailAddress(newEmail: string) {
  const response = await runPutRequest(getApiEndpoint("user/email/update"), {
    new_email: newEmail,
  });
  return makeApiResponse(response);
}

export async function updatePassword(
  oldPassword: string,
  newPassword: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(
    getApiEndpoint("user/password/update"),
    {
      old_password: oldPassword,
      new_password: newPassword,
    },
  );
  return makeApiResponse(response);
}

export async function confirmEmailAddress(
  authId: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(getApiEndpoint("user/email/confirm"), {
    auth_id: authId,
  });
  return makeApiResponse(response);
}

export type MarketingEmailType =
  | "product_updates"
  | "product_offers"
  | "product_feedback";

export async function subscribeUserToEmailType(
  emailType: MarketingEmailType,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getApiEndpoint("user/marketing/subscribe"),
    {
      type: emailType,
    },
  );
  return makeApiResponse(response);
}

export async function unsubscribeUserFromEmailType(
  emailType: MarketingEmailType,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getApiEndpoint("user/marketing/unsubscribe"),
    {
      type: emailType,
    },
  );
  return makeApiResponse(response);
}
