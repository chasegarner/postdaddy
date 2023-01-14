export type LoginStatus =
  | "INVALID_CREDENTIALS"
  | "PASSWORD_TOO_SIMPLE"
  | "BAD_OR_MISSING_CREDENTIALS"
  | "USERNAME_TAKEN"
  | "OTHER_BAD_INPUT"
  | "USER_NOT_PERMITTED"
  | "SYSTEM_ERROR"
  | "UNSUPPORTED"
  | "UNKNOWN";

export const loginFailedMessagesEnUs: Record<LoginStatus, string> = {
  INVALID_CREDENTIALS:
    "User with the given username and password does not exist.",
  PASSWORD_TOO_SIMPLE:
    "Password is too simple. Must be at least 8 characters long.",
  BAD_OR_MISSING_CREDENTIALS: "Missing username and/or password.",
  USERNAME_TAKEN: "An account already exists for this email address.",
  OTHER_BAD_INPUT: "Login request failed.",
  USER_NOT_PERMITTED:
    "User is not allowed to use PostDaddy. For more information, contact support.",
  SYSTEM_ERROR: "An unknown error occurred. Please try again later.",
  UNSUPPORTED: "This feature is not available in this stage.",
  UNKNOWN: "Could not log in. Check your internet connection.",
};

interface CodeLoginErrorType {
  type: "code";
  error: LoginStatus;
}

interface MessageLoginErrorType {
  type: "message";
  error: string;
}

export type LoginErrorType = CodeLoginErrorType | MessageLoginErrorType;

export interface LocalLoginResponseType {
  auth: string;
  refresh: string;
  csrf: string;
}
