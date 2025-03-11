import { GeneralApiErrorType, GenericErrorResponse } from "@/api/base";
import { ApplicationData } from "./context";
import { PostErrorType, postErrorStringBuilders } from "./post";
import {
  SubscriptionErrorType,
  subscriptionErrorStringBuilders,
} from "./subscriptions";

export interface ValidationErrorResponse {
  status: "error";
  type: "validation";
  error: Record<string, string | string[]>;
}

function buildValidationErrorString(
  applicationData: ApplicationData,
  error: ValidationErrorResponse,
) {
  return "A validation error occurred.";
}

type TypedError =
  | ValidationErrorResponse
  | PostErrorType
  | SubscriptionErrorType;
type TypedErrorCode = TypedError["type"];
export type TypedApiErrorType = GeneralApiErrorType | TypedError;

const errorTypeToStringBuilder: Record<
  TypedErrorCode,
  (applicationData: ApplicationData, error: any) => string
> = {
  ...postErrorStringBuilders,
  ...subscriptionErrorStringBuilders,
  validation: buildValidationErrorString,
};

export function getTypedApiErrorMessage(
  applicationData: ApplicationData,
  error: TypedApiErrorType,
) {
  if (typeof error === "string") {
    return error;
  } else if (Array.isArray(error)) {
    return error.join("\n");
  } else if ("type" in error) {
    return errorTypeToStringBuilder[error.type](applicationData, error);
  }
  return error.error;
}

export function getTypedErrorResponse(error: TypedApiErrorType) {
  if (typeof error === "string" || Array.isArray(error) || !("type" in error)) {
    return undefined;
  }
  return error;
}

export function getApiErrorMessage(error: GeneralApiErrorType) {
  if (typeof error === "string") {
    return error;
  } else if (Array.isArray(error)) {
    return error.join("\n");
  }
  return error.error;
}
