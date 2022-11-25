export type LoginStatus =
  | "INVALID_CREDENTIALS"
  | "PASSWORD_TOO_SIMPLE"
  | "BAD_OR_MISSING_CREDENTIALS"
  | "USERNAME_TAKEN"
  | "OTHER_BAD_INPUT"
  | "USER_NOT_PERMITTED"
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
  UNKNOWN: "Could not log in. Check your internet connection.",
};
