import Cookies from "js-cookie";
import request from "superagent";

function makeGetRequest(url: string) {
  return makeBaseRequest(request.get(url));
}

export async function runGetRequest(
  url: string,
  queryArgs?: Record<string, string>
) {
  const request = makeGetRequest(url);

  if (queryArgs) {
    request.query(queryArgs);
  }

  return await runRequest(request);
}

function makePostRequest(url: string) {
  return makeBaseRequest(request.post(url));
}

export async function runPostRequest(
  url: string,
  body?: string | object | FormData
) {
  return await runRequest(makePostRequest(url).send(body));
}

function makePutRequest(url: string) {
  return makeBaseRequest(request.put(url));
}

export async function runPutRequest(
  url: string,
  body?: string | object | FormData,
  queryArgs?: Record<string, string>
) {
  return await runRequest(
    makePutRequest(url)
      .query(queryArgs ?? {})
      .send(body)
  );
}

function makeDeleteRequest(url: string) {
  return makeBaseRequest(request.delete(url));
}

export async function runDeleteRequest(url: string, body: string | object) {
  return await runRequest(makeDeleteRequest(url).send(body));
}

function makeBaseRequest(request: request.SuperAgentRequest) {
  request
    .set("Authorization", "ok") // Key this per user. May make lookups faster.
    .withCredentials()
    .retry(0);

  if (location.hostname === "localhost") {
    request.set("x-auth", Cookies.get("auth") ?? "");
    request.set("x-refresh", Cookies.get("refresh") ?? "");
  }

  return request;
}

export function clearLoginCookies() {
  Cookies.remove("auth");
  Cookies.remove("refresh");
  Cookies.remove("logged-in");
}

export async function refreshTokens(
  onSuccess?: (result: request.Response) => void
) {
  let result;
  try {
    result = await makePostRequest(
      `https://auth.${SERVICE_URL}/v1/refresh-token`
    );
  } catch (e) {
    // Get error and check for 403 or 401? Cause being offline triggers this too.
    // alert(e);
    //clearLoginCookies();
    if (window.location.hostname === "localhost") {
      window.location.replace("http://localhost:8080/login");
    } else {
      window.location.replace(`https://${SERVICE_URL}/login`);
    }
  }
  if (result) {
    if (result.statusCode == 200) {
      storeCredentialsIfLocalhost(result);
      onSuccess?.(result);
    }
  }
}

function storeCredentialsIfLocalhost(result: request.Response) {
  // TODO: Ensure that we're not in the prod stage
  if (window.location.hostname === "localhost") {
    Cookies.set("auth", result.body["auth"]);
    Cookies.set("refresh", result.body["refresh"]);
    Cookies.set("logged-in", result.body["logged-in"]);
  }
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
      if (
        error.status === 403 &&
        error.response &&
        error.response.body["message"] === "Forbidden"
      ) {
        await refreshTokens();
        // throw new TokenExpiredError("Tokens expired, refreshing");
        return await request;
      }
      return error.response!;
    }
    throw e;
  }
}

class TokenExpiredError extends Error {
  constructor(message: string) {
    super(message);
    console.log("We've hit a token expired error");
    this.name = "TokenExpiredError";
  }
}
