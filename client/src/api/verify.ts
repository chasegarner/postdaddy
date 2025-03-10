import { z } from "zod";

import { ApiResponse, makeApiEndpoint, makePostRequest } from "@/api/base";

const nullResponse = z.null();

export async function resendVerificationEmail(): ApiResponse<null> {
  return await makePostRequest(
    makeApiEndpoint("/user/email/resend-verify"),
    nullResponse,
  );
}
