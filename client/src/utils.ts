import Cookies from "js-cookie";
import request from "superagent";
import { getApiEndpoint, getAuthEndpoint } from "./api/base";
import { logout } from "./api/logout";
import { addSpoofHeadersToRequest } from "./team";

const FIFTEEN_SECONDS = 15000;

export interface NoDataError {
  status: "no-response";
  timeout: boolean;
}

function makeGetRequest(url: string, queryArgs?: Record<string, string>) {
  const req = makeBaseRequest(request.get(url));
  if (queryArgs) {
    req.query(queryArgs);
  }
  return req;
}

function makeSimpleGetRequest(url: string, queryArgs?: Record<string, string>) {
  const req = makeSimpleBaseRequest(request.get(url));
  if (queryArgs) {
    req.query(queryArgs);
  }
  return req;
}

export async function runGetRequest(
  url: string,
  queryArgs?: Record<string, string>
) {
  return await runRequest(
    () => makeGetRequest(url, queryArgs),
    FIFTEEN_SECONDS
  );
}

export async function runSimpleGetRequest(
  url: string,
  queryArgs?: Record<string, string>
) {
  return await runSimpleRequest(() => makeSimpleGetRequest(url, queryArgs));
}

function makePostRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>,
  includeSpoofHeaders: boolean = true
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
    total: number | undefined
  ) => void
) {
  return await runRequest(
    () => {
      const request = makePostRequest(
        url,
        body,
        queryArgs,
        includeSpoofHeaders
      );
      if (progressCallback) {
        request.on("progress", function (e) {
          progressCallback(e.percent, e.loaded, e.total);
        });
      }
      return request;
    },
    progressCallback ? undefined : FIFTEEN_SECONDS
  );
}

function makePutRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>
) {
  return makeBaseRequest(
    request
      .put(url)
      .query(queryArgs ?? {})
      .send(body)
  );
}

export async function runPutRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>
) {
  return await runRequest(
    () => makePutRequest(url, body, queryArgs),
    FIFTEEN_SECONDS
  );
}

function makeDeleteRequest(url: string, body: string | object) {
  return makeBaseRequest(request.delete(url).send(body));
}

export async function runDeleteRequest(url: string, body: string | object) {
  return await runRequest(() => makeDeleteRequest(url, body), FIFTEEN_SECONDS);
}

function makeBaseRequest(
  request: request.SuperAgentRequest,
  includeSpoofHeaders: boolean = true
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
      false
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
  // TODO: Ensure that we're not in the prod stage
  if (window.location.hostname.endsWith(".internal")) {
    Cookies.set("auth", result.body["auth"]);
    Cookies.set("refresh", result.body["refresh"]);
    Cookies.set("logged-in", result.body["logged-in"]);
  }
}

export async function runRequest(
  requestMaker: () => request.SuperAgentRequest,
  timeout: number | undefined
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
              response: 15000,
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
  requestMaker: () => request.SuperAgentRequest
) {
  try {
    return await requestMaker().timeout({
      response: 15000,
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
