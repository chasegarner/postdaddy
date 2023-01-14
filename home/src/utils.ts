import axios, { AxiosError, AxiosResponse } from "axios";
import Cookies from "js-cookie";
import { LocalLoginResponseType } from "./model";

export function storeCredentialsIfLocalhost(
  result: AxiosResponse<LocalLoginResponseType>
) {
  if (window.location.hostname.endsWith(".internal")) {
    Cookies.set("auth", result.data.auth, {
      domain: window.location.hostname,
    });
    Cookies.set("refresh", result.data.refresh, {
      domain: window.location.hostname,
    });
    Cookies.set("logged-in", "true", {
      domain: window.location.hostname,
    });
    Cookies.set("csrf", result.data.csrf, {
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
  request: Promise<AxiosResponse>,
  autoRetry: boolean = true
) {
  try {
    return await request;
  } catch (e: any) {
    const error = e as AxiosError;
    if (error.response) {
      return error.response;
    } else if (error.request) {
      // The request was made but no response was received
      return undefined;
    } else {
      // Something happened in setting up the request that triggered an Error
      return undefined;
    }
  }
}

function BASE_ENDPOINT() {
  return AUTH_ENDPOINT_BASE;
}
export function getApiEndpoint(suffix: string) {
  return `${BASE_ENDPOINT()}/${suffix}`;
}
