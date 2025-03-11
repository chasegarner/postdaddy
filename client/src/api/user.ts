import {
  ApiResponse,
  makeApiEndpoint,
  makePostRequest,
  makePutRequest,
  nullResponse,
} from "@/api/base";

export async function updateUserName(name: string): ApiResponse<null> {
  return await makePutRequest(makeApiEndpoint("/user/name"), nullResponse, {
    json: { name },
  });
}

export async function updateEmailAddress(newEmail: string): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/user/email/update"),
    nullResponse,
    {
      json: { new_email: newEmail },
    },
  );
}

export async function updatePassword(
  oldPassword: string,
  newPassword: string,
): ApiResponse<null> {
  return await makePostRequest(
    makeApiEndpoint("/user/password/update"),
    nullResponse,
    {
      json: {
        old_password: oldPassword,
        new_password: newPassword,
      },
    },
  );
}

export async function confirmEmailAddress(authId: string): ApiResponse<null> {
  return await makePostRequest(
    makeApiEndpoint("/user/email/confirm"),
    nullResponse,
    {
      json: { auth_id: authId },
    },
  );
}

export type MarketingEmailType =
  | "product_updates"
  | "product_offers"
  | "product_feedback";

export async function subscribeUserToEmailType(
  emailType: MarketingEmailType,
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/user/marketing/subscribe"),
    nullResponse,
    {
      json: {
        type: emailType,
      },
    },
  );
}

export async function unsubscribeUserFromEmailType(
  emailType: MarketingEmailType,
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/user/marketing/unsubscribe"),
    nullResponse,
    {
      json: {
        type: emailType,
      },
    },
  );
}

export async function skipOnboarding(): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/user/skip-onboarding"),
    nullResponse,
  );
}
