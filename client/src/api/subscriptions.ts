import {
  PaymentPeriod,
  SubscriptionPrices,
  PaymentCard,
  CompedSubscription,
} from "@/model/subscriptions";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";
import { ApplicationData, Price } from "./context";

interface GetSubscriptionPricesResponse extends GenericSuccessResponse {
  subscriptions: SubscriptionPrices;
}

export async function getSubscriptionPrices(): AsyncApiResponse<GetSubscriptionPricesResponse> {
  const response = await runGetRequest(getApiEndpoint("subscription/prices"));
  return makeApiResponse(response);
}

interface GetSubscriptionUpdatePricesResponse
  extends GetSubscriptionPricesResponse {
  caveat: boolean;
}

export async function getSubscriptionUpdatePrices(): AsyncApiResponse<GetSubscriptionUpdatePricesResponse> {
  const response = await runGetRequest(
    getApiEndpoint("subscription/update/prices"),
  );
  return makeApiResponse(response);
}

export type SubscriptionPeriod = "monthly" | "annual";
export type SubscriptionPlan = "basic" | "standard" | "premium";

type CheckoutUrlResponse = GenericSuccessResponse & {
  url: string;
};

export async function getCheckoutLinkForSubscription(
  plan: SubscriptionPlan,
  period: SubscriptionPeriod,
): AsyncApiResponse<CheckoutUrlResponse> {
  const response = await runGetRequest(
    getApiEndpoint("subscription/initiate"),
    {
      plan,
      period,
    },
  );
  return makeApiResponse(response);
}

export async function getChangePaymentMethodUrl(): AsyncApiResponse<CheckoutUrlResponse> {
  const response = await runGetRequest(
    getApiEndpoint("subscription/payment/change"),
  );
  return makeApiResponse(response);
}

const CHURN_CODES = [
  "no_longer_needed",
  "missing_features",
  "difficult_to_use",
  "too_expensive",
  "reliability_issues",
  "support_issues",
  "switched_to_competitor",
  "other",
] as const;

export type ChurnCode = (typeof CHURN_CODES)[number];

export async function cancelSubscription(
  code: ChurnCode,
  feedback: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("subscription/cancel"), {
    code,
    feedback,
  });
  return makeApiResponse(response);
}

export async function undoCancelSubscription(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getApiEndpoint("subscription/cancel/undo"),
  );
  return makeApiResponse(response);
}

interface UpgradePreviewChangeSubscriptionResponse {
  preview: true;
  updated: false;
  type: "upgrade";
  total: Price;
}

interface UpgradeChangeSubscriptionResponse {
  preview: false;
  updated: true;
  type: "upgrade";
}

interface UpgradePaymentRequiredChangeSubscriptionResponse {
  preview: false;
  updated: false;
  type: "upgrade";
  payment_intent: string;
}

interface DowngradePreviewChangeSubscriptionResponse {
  preview: true;
  updated: false;
  type: "downgrade";
  effective_date: string | null;
  total: Price;
}

interface DowngradeChangeSubscriptionResponse {
  preview: false;
  updated: true;
  applies: "immediate" | "scheduled";
  type: "downgrade";
}

interface RestoreChangeSubscriptionResponse {
  preview: false;
  updated: true;
  type: "restore";
}

interface RestorePreviewChangeSubscriptionResponse {
  preview: true;
  updated: false;
  type: "restore";
}

export type PreviewChangeSubscriptionResponse =
  | UpgradePreviewChangeSubscriptionResponse
  | DowngradePreviewChangeSubscriptionResponse
  | RestorePreviewChangeSubscriptionResponse;
export type ChangeSubscriptionResponse =
  | UpgradeChangeSubscriptionResponse
  | UpgradePaymentRequiredChangeSubscriptionResponse
  | DowngradeChangeSubscriptionResponse
  | RestoreChangeSubscriptionResponse;

export function previewChangeSubscription(
  plan: string,
  period: PaymentPeriod,
  current_plan: string,
  current_period: PaymentPeriod,
): AsyncApiResponse<PreviewChangeSubscriptionResponse> {
  return _changeSubscription(
    plan,
    period,
    current_plan,
    current_period,
    true,
  ) as AsyncApiResponse<PreviewChangeSubscriptionResponse>;
}

export function changeSubscription(
  plan: string,
  period: PaymentPeriod,
  current_plan: string,
  current_period: PaymentPeriod,
): AsyncApiResponse<ChangeSubscriptionResponse> {
  return _changeSubscription(
    plan,
    period,
    current_plan,
    current_period,
    false,
  ) as AsyncApiResponse<ChangeSubscriptionResponse>;
}

async function _changeSubscription(
  plan: string,
  period: PaymentPeriod,
  current_plan: string,
  current_period: PaymentPeriod,
  preview: boolean,
) {
  const response = await runPutRequest(getApiEndpoint("subscription/update"), {
    plan,
    period,
    current_plan,
    current_period,
    confirm: !preview,
  });
  return makeApiResponse(response, new Set([200, 402]));
}

interface GetPaymentMethodResponse extends GenericSuccessResponse {
  card: PaymentCard;
}

export async function getPaymentMethod(): AsyncApiResponse<GetPaymentMethodResponse> {
  const response = await runGetRequest(getApiEndpoint("subscription/payment"));
  return makeApiResponse(response);
}

export interface GetNextPaymentResponse extends GenericSuccessResponse {
  next: Price | null;
}

export async function getNextPayment(): AsyncApiResponse<GetNextPaymentResponse> {
  const response = await runGetRequest(
    getApiEndpoint("subscription/payment/next"),
  );
  return makeApiResponse(response);
}

export interface ConfirmSubscriptionResponse extends GenericSuccessResponse {
  confirmed: boolean;
}

export async function confirmSubscription(): AsyncApiResponse<ConfirmSubscriptionResponse> {
  const response = await runGetRequest(getApiEndpoint("subscription/confirm"));
  return makeApiResponse(response);
}

export async function adminSendUserCompOffer(
  email: string,
  plan: string,
  period: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(
    getApiEndpoint("admin/subscription/comp/grant"),
    {
      email,
      plan,
      period,
    },
  );
  return makeApiResponse(response);
}

export async function adminRevokeCompOffer(
  email: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("admin/subscription/comp"),
    {
      email,
    },
  );
  return makeApiResponse(response);
}

export async function adminLockSubscriptionPricingTier(
  email: string,
  tier: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getApiEndpoint("admin/subscription/tier"),
    {
      email,
      tier,
    },
  );
  return makeApiResponse(response);
}

export async function adminRevokeSubscriptionPricingTier(
  email: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("admin/subscription/tier"),
    {
      email,
    },
  );
  return makeApiResponse(response);
}

export interface GetComplimentarySubscriptionDetailsResponse
  extends GenericSuccessResponse {
  subscription: CompedSubscription;
  normal_price: Price;
}

export async function getComplimentarySubscriptionDetails(): AsyncApiResponse<GetComplimentarySubscriptionDetailsResponse> {
  const response = await runGetRequest(getApiEndpoint("subscription/comp"));
  return makeApiResponse(response);
}

type AcceptComplimentarySubscriptionResponse = GenericSuccessResponse & {
  url: string;
};

export async function acceptComplimentarySubscription(): AsyncApiResponse<AcceptComplimentarySubscriptionResponse> {
  const response = await runPostRequest(
    getApiEndpoint("subscription/comp/accept"),
  );
  return makeApiResponse(response);
}

export async function declineComplimentarySubscription(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPostRequest(
    getApiEndpoint("subscription/comp/deny"),
  );
  return makeApiResponse(response);
}

export interface NoSubscriptionError {
  status: "error";
  type: "no-subscription";
}

export interface SubscriptionChangesNotAllowedError {
  status: "error";
  type: "subscription-changes-not-allowed";
  error: {
    reason: "subscription-billing-period-reached";
  };
}

export interface SubscriptionUpdateInProgressError {
  status: "error";
  type: "subscription-update-in-progress";
}

export interface SubscriptionStateOutOfDateError {
  status: "error";
  type: "subscription-state-out-of-date-error";
}

export type NewSubscriptionsDisabledError = {
  status: "error";
  type: "new-subscriptions-disabled";
};

export type UpdateSubscriptionDisabledError = {
  status: "error";
  type: "update-subscription-disabled";
};

export type ResumeSubscriptionDisabledError = {
  status: "error";
  type: "resume-subscription-disabled";
};

function buildChangesNotAllowedError(
  _applicationContext: ApplicationData,
  _error: SubscriptionChangesNotAllowedError,
) {
  return "It is too close to the billing period to make changes to your subscription.";
}

export type SubscriptionErrorType =
  | NoSubscriptionError
  | SubscriptionChangesNotAllowedError
  | SubscriptionUpdateInProgressError
  | SubscriptionStateOutOfDateError
  | NewSubscriptionsDisabledError
  | UpdateSubscriptionDisabledError
  | ResumeSubscriptionDisabledError;
export const subscriptionErrorStringBuilders: Record<
  SubscriptionErrorType["type"],
  (applicationData: ApplicationData, error: any) => string
> = {
  "no-subscription": () => "You don't have a PostDaddy subscription.",
  "subscription-changes-not-allowed": buildChangesNotAllowedError,
  "subscription-update-in-progress": () =>
    "Can't change your subscription. A scheduled subscription downgrade is already in-progress.",
  "subscription-state-out-of-date-error": () =>
    "Your subscription has changed since loading this page. Please reload the page, and try again.",
  "update-subscription-disabled": () =>
    "Subscriptions can't be modified right now. Please see our service bulletin for more details.",
  "resume-subscription-disabled": () =>
    "Canceled subscriptions can't be resumed right now. Please see our service bulletin for more details.",
  "new-subscriptions-disabled": () =>
    "New subscriptions can't be created right now. Please see our service bulletin for more details.",
};
