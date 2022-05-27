import request from "superagent";
import Cookies from "js-cookie";

export function storeCredentialsIfLocalhost(result: request.Response) {
  // TODO: Ensure that we're not in the prod stage
  if (window.location.hostname === "localhost") {
    Cookies.set("auth", result.body["auth"]);
    Cookies.set("refresh", result.body["refresh"]);
    Cookies.set("logged-in", "true");
  }
}

export function redirectToMainApp() {
  if (window.location.hostname === "localhost") {
    window.location.replace("http://localhost:8081");
  } else {
    window.location.replace(`https://app.${SERVICE_URL}`);
  }
}

export function getLoggedIn() {
  const loggedInCookie = Cookies.get("logged-in");
  return loggedInCookie !== undefined && loggedInCookie !== "";
}

export async function runRequest(
  request: request.SuperAgentRequest,
  autoRetry: boolean = true
) {
  try {
    return await request;
  } catch (e: any) {
    if ("response" in e && "status" in e) {
      const error = e as request.ResponseError;
      return error.response!;
    }
    throw e;
  }
}
