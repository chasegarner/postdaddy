import request from "superagent";
import Cookies from "js-cookie";

export function storeCredentialsIfLocalhost(result: request.Response) {
  if (window.location.hostname.endsWith(".internal")) {
    Cookies.set("auth", result.body["auth"], {
      domain: window.location.hostname,
    });
    Cookies.set("refresh", result.body["refresh"], {
      domain: window.location.hostname,
    });
    Cookies.set("logged-in", "true", {
      domain: window.location.hostname,
    });
  }
}

export function redirectToMainApp() {
  const scheme = window.location.protocol === "https:" ? "https:" : "http:";
  window.location.replace(`${scheme}//app.${APP_DOMAIN_NAME}`);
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

function BASE_ENDPOINT() {
  return AUTH_ENDPOINT_BASE;
}
export function getApiEndpoint(suffix: string) {
  return `${BASE_ENDPOINT()}/${suffix}`;
}
