import { runPostRequest, runPutRequest } from "@/client";
import { ApiResponse, makeApiEndpoint, makePutRequest } from "@/api/base";

export async function updateUserName(name: string): ApiResponse<null> {
  return await makePutRequest(makeApiEndpoint("/user/name"), null, {
    json: { name },
  });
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
): ApiResponse<GenericSuccessResponse> {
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
): ApiResponse<GenericSuccessResponse> {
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
): ApiResponse<GenericSuccessResponse> {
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
): ApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getApiEndpoint("user/marketing/unsubscribe"),
    {
      type: emailType,
    },
  );
  return makeApiResponse(response);
}
