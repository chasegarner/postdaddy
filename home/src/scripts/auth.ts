import { AUTH_ENDPOINT_BASE } from "./config";

type AuthenticationErrorCode =
  | "INVALID_CREDENTIALS"
  | "PASSWORD_TOO_SIMPLE"
  | "BAD_OR_MISSING_CREDENTIALS"
  | "USERNAME_TAKEN"
  | "OTHER_BAD_INPUT"
  | "USER_BANNED"
  | "SYSTEM_ERROR"
  | "UNSUPPORTED"
  | "PASSWORD_RESET_NOT_FOUND"
  | "SOCIAL_LOGIN_ERROR"
  | "FETCH"
  | "UNKNOWN"
  | "TEMPORARY_SIGN_UP_ERROR"
  | "NEW_SIGN_UPS_DISABLED"
  | "SIGN_INS_DISABLED";

export const loginFailedMessagesEnUs: Record<AuthenticationErrorCode, string> =
  {
    INVALID_CREDENTIALS:
      "User with the given username and password does not exist.",
    PASSWORD_TOO_SIMPLE:
      "Password is too simple. Must be at least 8 characters long.",
    BAD_OR_MISSING_CREDENTIALS: "Missing username and/or password.",
    USERNAME_TAKEN: "An account already exists for this email address.",
    OTHER_BAD_INPUT: "Login request failed.",
    USER_BANNED: "User has been banned from PostDaddy.",
    SYSTEM_ERROR: "An unknown error occurred. Please try again later.",
    UNSUPPORTED: "This feature is not available in this stage.",
    PASSWORD_RESET_NOT_FOUND:
      "Password reset request expired. Please try again.",
    SOCIAL_LOGIN_ERROR: "Social login request failed. Please try again later.",
    FETCH:
      "Could not connect to PostDaddy. Check your internet connection or try again later.",
    UNKNOWN: "Could not log in. Check your internet connection.",
    TEMPORARY_SIGN_UP_ERROR:
      "Could not process your sign up. Please wait 15 seconds, then try again.",
    NEW_SIGN_UPS_DISABLED:
      "New sign-ups for PostDaddy are currently disabled. We'll be back at a later date. Thank you for your interest!",
    SIGN_INS_DISABLED:
      "PostDaddy is currently unavailable. We will return in the future!",
  };

interface CodeAuthenticationError {
  status: "error";
  type: "code";
  error: AuthenticationErrorCode;
}

interface MessageAuthenticationError {
  status: "error";
  type: "message";
  error: string;
}

const fetchError: CodeAuthenticationError = {
  status: "error",
  type: "code",
  error: "FETCH",
};

export type AuthenticationError =
  | CodeAuthenticationError
  | MessageAuthenticationError;

type SuccessReponse<T> = [true, T];
type FailureResponse = [false, AuthenticationError];
type ApiResponse<T> = SuccessReponse<T> | FailureResponse;

export interface LocalhostLoginResponse {
  auth: string;
  refresh: string;
  csrf: string;
}

export type SocialProvider = "google" | "facebook";

export async function login(
  email: string,
  password: string,
): Promise<ApiResponse<LocalhostLoginResponse>> {
  let response: Response;
  try {
    response = await fetch(getAuthEndpoint("login"), {
      method: "POST",
      body: JSON.stringify({
        username: email,
        password,
      }),
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    return [false, fetchError];
  }

  if (response.ok) {
    const data: LocalhostLoginResponse = await response.json();
    return [true, data];
  }
  const data: AuthenticationError = await response.json();
  return [false, data];
}

export function getAuthEndpoint(suffix: string) {
  return `${AUTH_ENDPOINT_BASE}/${suffix}`;
}

interface InitiateSocialLoginSuccessResponse {
  status: "success";
  uri: string;
}

type InitiateSocialLoginResponse =
  | InitiateSocialLoginSuccessResponse
  | CodeAuthenticationError;

export async function loginWithSocialAccount(
  serviceName: SocialProvider,
): Promise<ApiResponse<string>> {
  let response: Response;
  try {
    response = await fetch(
      `${getAuthEndpoint("init-social-login")}?type=${encodeURIComponent(
        serviceName,
      )}`,
    );
  } catch {
    return [false, fetchError];
  }

  const data: InitiateSocialLoginResponse = await response.json();

  if (data.status === "success") {
    return [true, data.uri];
  }

  return [false, data];
}

export async function createUser(
  email: string,
  password: string,
  optInToMarketing: boolean,
): Promise<ApiResponse<LocalhostLoginResponse>> {
  let response: Response;
  try {
    response = await fetch(getAuthEndpoint("sign-up"), {
      method: "POST",
      body: JSON.stringify({
        username: email,
        password,
        marketing_opt_in: optInToMarketing,
      }),
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    return [false, fetchError];
  }

  if (response.ok) {
    const data: LocalhostLoginResponse = await response.json();
    return [true, data];
  }

  const data: AuthenticationError = await response.json();
  return [false, data];
}

interface SendPasswordEmailResponse {
  status: "success";
}

export async function sendPasswordResetEmail(
  email: string,
): Promise<ApiResponse<string>> {
  let response: Response;
  try {
    response = await fetch(getAuthEndpoint("reset-password"), {
      method: "POST",
      body: JSON.stringify({
        username: email,
      }),
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    return [false, fetchError];
  }

  const data: SendPasswordEmailResponse | CodeAuthenticationError =
    await response.json();

  if (response.ok && data.status === "success") {
    return [true, email];
  }

  return [false, data.status === "error" ? data : fetchError];
}

interface ChangePasswordResponse {
  status: "success";
}

export async function changePassword(
  code: string,
  newPassword: string,
): Promise<ApiResponse<string>> {
  let response: Response;

  try {
    response = await fetch(getAuthEndpoint("reset-password/confirm"), {
      method: "POST",
      body: JSON.stringify({
        code,
        new_password: newPassword,
      }),
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    return [false, fetchError];
  }

  if (response.ok) {
    const data: ChangePasswordResponse = await response.json();
    return [true, data.status];
  }

  const data: AuthenticationError = await response.json();
  return [false, data];
}
