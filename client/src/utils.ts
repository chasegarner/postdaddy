import Cookies from "js-cookie";
import request from "superagent";
import { getAuthEndpoint } from "./api/base";
import { logout } from "./api/logout";
import { addSpoofHeadersToRequest } from "./team";

const STANDARD_REQUEST_TIMEOUT_IN_MS = 20000;

export interface NoDataError {
  status: "no-response";
  timeout: boolean;
}

function makeGetRequest(
  url: string,
  queryArgs?: Record<string, string | string[] | undefined>,
) {
  const req = makeBaseRequest(request.get(url));
  if (queryArgs) {
    req.query(queryArgs);
  }
  return req;
}

function makeSimpleGetRequest(
  url: string,
  queryArgs?: Record<string, string | string[] | undefined>,
) {
  const req = makeSimpleBaseRequest(request.get(url));
  if (queryArgs) {
    req.query(queryArgs);
  }
  return req;
}

export async function runGetRequest(
  url: string,
  queryArgs?: Record<string, string | string[] | undefined>,
) {
  return await runRequest(
    () => makeGetRequest(url, queryArgs),
    STANDARD_REQUEST_TIMEOUT_IN_MS,
  );
}

export async function runSimpleGetRequest(
  url: string,
  queryArgs?: Record<string, string>,
) {
  return await runSimpleRequest(() => makeSimpleGetRequest(url, queryArgs));
}

function makePostRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>,
  includeSpoofHeaders: boolean = true,
) {
  return makeBaseRequest(request.post(url), includeSpoofHeaders)
    .query(queryArgs ?? {})
    .send(body);
}

export async function runPostRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>,
  includeSpoofHeaders: boolean = true,
  progressCallback?: (
    percent: number | undefined,
    loaded: number,
    total: number | undefined,
  ) => void,
) {
  return await runRequest(
    () => {
      const request = makePostRequest(
        url,
        body,
        queryArgs,
        includeSpoofHeaders,
      );
      if (progressCallback) {
        request.on("progress", function (e) {
          progressCallback(e.percent, e.loaded, e.total);
        });
      }
      return request;
    },
    progressCallback ? undefined : STANDARD_REQUEST_TIMEOUT_IN_MS,
  );
}

function makePutRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>,
) {
  return makeBaseRequest(
    request
      .put(url)
      .query(queryArgs ?? {})
      .send(body),
  );
}

export async function runPutRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>,
) {
  return await runRequest(
    () => makePutRequest(url, body, queryArgs),
    STANDARD_REQUEST_TIMEOUT_IN_MS,
  );
}

function makeDeleteRequest(url: string, body: string | object) {
  return makeBaseRequest(request.delete(url).send(body));
}

export async function runDeleteRequest(url: string, body: string | object) {
  return await runRequest(
    () => makeDeleteRequest(url, body),
    STANDARD_REQUEST_TIMEOUT_IN_MS,
  );
}

function makeBaseRequest(
  request: request.SuperAgentRequest,
  includeSpoofHeaders: boolean = true,
) {
  request
    .set("Authorization", "ok") // Key this per user. May make lookups faster.
    .withCredentials()
    .retry(0);

  if (includeSpoofHeaders) {
    addSpoofHeadersToRequest(request);
  }

  if (location.hostname.endsWith(".internal")) {
    request.set("x-auth", Cookies.get("auth") ?? "");
    request.set("x-refresh", Cookies.get("refresh") ?? "");
  }

  request.set("x-csrf", Cookies.get("csrf") ?? "");

  return request;
}

function makeSimpleBaseRequest(request: request.SuperAgentRequest) {
  request.retry(0);

  return request;
}

async function refreshTokens() {
  let result;
  try {
    result = await makePostRequest(
      getAuthEndpoint("refresh-token"),
      undefined,
      undefined,
      false,
    );
  } catch (e) {
    return false;
  }
  if (result) {
    if (result.statusCode == 200) {
      storeCredentialsIfLocalhost(result);
      return true;
    }
  }
  return false;
}

function storeCredentialsIfLocalhost(result: request.Response) {
  if (window.location.hostname.endsWith(".internal")) {
    Cookies.set("auth", result.body["auth"]);
    Cookies.set("refresh", result.body["refresh"]);
    Cookies.set("logged-in", result.body["logged-in"]);
    Cookies.set("csrf", result.body["csrf"]);
  }
}

export async function runRequest(
  requestMaker: () => request.SuperAgentRequest,
  timeout: number | undefined,
) {
  try {
    return await requestMaker().timeout({
      response: timeout,
    });
  } catch (e: any) {
    if ("response" in e && "status" in e) {
      const error = e as request.ResponseError;
      if (
        error.status === 403 &&
        error.response &&
        error.response.body["message"] === "Forbidden"
      ) {
        const tokensRefreshed = await refreshTokens();
        if (tokensRefreshed) {
          try {
            return await requestMaker().timeout({
              response: STANDARD_REQUEST_TIMEOUT_IN_MS,
            });
          } catch (e: any) {
            if ("response" in e && "status" in e) {
              const error = e as request.ResponseError;
              return error.response!;
            }
            const error: NoDataError = {
              status: "no-response",
              timeout: "timeout" in e,
            };
            return error;
          }
        } else {
          logout();
        }
      }
      return error.response!;
    }
    const error: NoDataError = {
      status: "no-response",
      timeout: "timeout" in e,
    };
    return error;
  }
}

export async function runSimpleRequest(
  requestMaker: () => request.SuperAgentRequest,
) {
  try {
    return await requestMaker().timeout({
      response: STANDARD_REQUEST_TIMEOUT_IN_MS,
    });
  } catch (e: any) {
    if ("response" in e && "status" in e) {
      const error = e as request.ResponseError;
      return error.response!;
    }
    const error: NoDataError = {
      status: "no-response",
      timeout: "timeout" in e,
    };
    return error;
  }
}

export function setPageTitle(pageName: string) {
  document.title = `${pageName} | ${APP_NAME}`;
}

export function resetPageTitle() {
  document.title = `${APP_NAME}`;
}

export function formatCurrency(
  value: number,
  currency: string,
  fractionDigits = 2,
) {
  if (Math.floor(value) === value) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency,
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    }).format(value);
  } else {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency,
    }).format(value);
  }
}

export function formatBytes(a: number, b = 2) {
  if (!+a) return "0 bytes";
  // Change 1000 to 1024 for [X]iB format
  const c = 0 > b ? 0 : b,
    d = Math.floor(Math.log(a) / Math.log(1000));
  return `${parseFloat((a / Math.pow(1000, d)).toFixed(c))} ${
    ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"][d]
  }`;
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function makeGrammaticalList(
  items: string[],
  conjunction: string = "and",
  quoteItems: boolean = true,
) {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return quoteItems ? `"${items[0]}"` : items[0];
  }

  let result = "";

  for (const index in items) {
    if (Number.parseInt(index) == items.length - 1) {
      result += `${conjunction} ${quoteItems ? `"` : ""}${items[index]}${
        quoteItems ? `"` : ""
      }`;
    } else {
      result += `${quoteItems ? `"` : ""}${items[index]}${
        quoteItems ? `"` : ""
      }${items.length > 2 ? "," : ""} `;
    }
  }

  return result;
}

export function truncateStringWithEllipsis(
  toShorten: string,
  targetLength: number,
) {
  if (toShorten.length < targetLength) {
    return toShorten;
  }
  return (
    toShorten.slice(0, targetLength - Math.min(3, toShorten.length)) + "..."
  );
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}
