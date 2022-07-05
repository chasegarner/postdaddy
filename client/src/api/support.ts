import { runPostRequest } from "../utils";
import { getApiEndpoint, makeApiResponse } from "./base";

export async function sendBugReport(message: string) {
  const response = await runPostRequest(getApiEndpoint("support/bug"), {
    message: message,
    user_agent: navigator.userAgent,
    version: process.env["GIT_VERSION"] as string,
  });
  return makeApiResponse(response);
}

export async function sendFeedback(message: string) {
  const response = await runPostRequest(getApiEndpoint("support/feedback"), {
    message: message,
    version: process.env["GIT_VERSION"] as string,
  });
  return makeApiResponse(response);
}
