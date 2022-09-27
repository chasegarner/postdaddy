import { runPostRequest } from "../utils";
import { getApiEndpoint, makeApiResponse } from "./base";

interface SupportRequest {
  topic: string;
  message: string;
}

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

export async function sendSupportRequest(request: SupportRequest) {
  const response = await runPostRequest(getApiEndpoint("support/request"), {
    topic: request.topic,
    message: request.message,
    user_agent: navigator.userAgent,
    version: process.env["GIT_VERSION"] as string,
  });
  return makeApiResponse(response);
}
