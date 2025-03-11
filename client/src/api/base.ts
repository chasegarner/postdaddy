// TODO: Retries (actually, just use TanStack Query)
// TODO: If access token is expired, use refresh token to get another
// TODO: Update "options" to be more ergonomic per request method

import { z } from "zod";

export const nullResponse = z.null();

export type SuccessResponse<T> = {
  status: "success";
  data: T;
};
export type ErrorResponse<E> = {
  status: "error";
  error: E;
};

type Success<T> = {
  status: "success";
  data: T;
  code: number;
  headers: Headers;
};
type Failure<E> = {
  status: "failure";
  error: E;
  code: number;
};

type NotAuthorizedErrorData = {
  type: "not-authorized";
  message: string;
};
type ForbiddenErrorData = {
  type: "forbidden";
  message: string;
};
type NotFoundErrorData = {
  type: "not-found";
  message: string;
};
type UnhandledExceptionErrorData = {
  type: "exception";
  message: string;
  exception: {
    name: string;
    message: string;
    traceback: string[];
  };
};

export type BasicErrorResponse =
  | ErrorResponse<NotAuthorizedErrorData>
  | ErrorResponse<ForbiddenErrorData>
  | ErrorResponse<NotFoundErrorData>
  | ErrorResponse<UnhandledExceptionErrorData>;

export type Response<T, E = BasicErrorResponse> = Success<T> | Failure<E>;
export type ApiResponse<T, E = BasicErrorResponse> = Promise<Response<T, E>>;

export function makeApiEndpoint(path: string) {
  return `${MAIN_ENDPOINT_BASE}${path}`;
}

export function getAuthEndpoint(path: string) {
  return `${AUTH_ENDPOINT_BASE}/${path}`;
}

type ApiOptionsBase = {
  accessToken?: string;
  abortController?: AbortController;
  query?: Record<string, string | number | boolean | string[] | undefined>;
};

type JsonApiOptions = ApiOptionsBase & { json?: object };
type FormDataApiOptions = ApiOptionsBase & { formData?: FormData };

type ApiOptions = JsonApiOptions | FormDataApiOptions;

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makeGetRequest<Z extends z.ZodType<any>>(
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  return await makeRequest("GET", endpoint, responseSchema, options);
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makePutRequest<Z extends z.ZodType<any>>(
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  return await makeRequest("PUT", endpoint, responseSchema, options);
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makePostRequest<Z extends z.ZodType<any>>(
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  return await makeRequest("POST", endpoint, responseSchema, options);
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makePatchRequest<Z extends z.ZodType<any>>(
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  return await makeRequest("PATCH", endpoint, responseSchema, options);
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makeDeleteRequest<Z extends z.ZodType<any>>(
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  return await makeRequest("DELETE", endpoint, responseSchema, options);
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export async function makeRequest<Z extends z.ZodType<any>>(
  method: string,
  endpoint: string,
  responseSchema: Z,
  options: ApiOptions = {},
): ApiResponse<z.infer<Z>> {
  const request = new Request(
    options.query === undefined
      ? endpoint
      : `${endpoint}?${objToQueryString(options.query)}`,
    {
      method,
      credentials: "include",
      headers: {
        ...createAuthHeaders(options.accessToken),
      },
      body: getBody(options),
      signal: options.abortController?.signal,
    },
  );

  // Can throw, but fine because Tanstack Query
  const response = await fetch(request);
  return await processResponse(response, responseSchema);
}

function getBody(options: ApiOptions) {
  if ("json" in options) {
    return JSON.stringify(options.json);
  } else if ("formData" in options) {
    return options.formData;
  }
  return undefined;
}

function createAuthHeaders(authorizationToken: string | undefined) {
  const authHeaders: HeadersInit =
    authorizationToken === undefined
      ? {}
      : { Authorization: `Bearer ${authorizationToken}` };

  if (globalThis.location.hostname.endsWith(".internal")) {
    const localAccessToken = localStorage.getItem("access-token");
    if (localAccessToken !== null) {
      authHeaders["X-Access-Token"] = localAccessToken;
    }
    const localRefreshToken = localStorage.getItem("refresh-token");
    if (localRefreshToken) {
      authHeaders["X-Refresh-Token"] = localRefreshToken;
    }
  }

  const spooferHeader = localStorage.getItem("as");
  if (spooferHeader !== null) {
    authHeaders["X-Spoof-As"] = spooferHeader;
  }

  return authHeaders;
}

function objToQueryString(
  obj: Record<string, string | boolean | number | string[] | undefined>,
): string {
  // TODO: Need to support string[] and undefined
  const params = new URLSearchParams();
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      /* eslint-disable-next-line security/detect-object-injection */
      const value = obj[key];
      /* eslint-disable-next-line @typescript-eslint/no-unnecessary-condition */
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    }
  }
  return params.toString();
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
async function processResponse<Z extends z.ZodType<any>>(
  response: globalThis.Response,
  responseSchema: Z,
): ApiResponse<z.infer<Z>> {
  const contentType = response.headers.get("content-type");

  if (
    contentType === null ||
    !contentType.toLowerCase().includes("application/json")
  ) {
    throw new Error("Invalid content type");
  }

  // Can throw, but fine because Tanstack Query
  /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
  const jsonData = await response.json();

  if (!("status" in jsonData)) {
    throw new Error("Unrecognized response type");
  }

  /* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
  if (jsonData.status === "error") {
    return {
      status: "failure",
      error: jsonData.error,
      code: response.status,
    };
  }
  /* eslint-enable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */

  // Can throw, but fine because Tanstack Query
  /* eslint-disable-next-line @typescript-eslint/no-unsafe-member-access */
  const parsedData = responseSchema.parse(jsonData.data);

  return {
    status: "success",
    data: parsedData,
    code: response.status,
    headers: response.headers,
  };
}
