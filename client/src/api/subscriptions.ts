import { z } from "zod";
import {
  PaymentPeriod,
  subscriptionPricesSchema,
  paymentCardSchema,
  compedSubscriptionSchema,
} from "@/model/subscriptions";
import {
  ApiResponse,
  makeApiEndpoint,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
  nullResponse,
} from "@/api/base";
import { ApplicationData, Price, priceSchema } from "./context";

const getSubscriptionPricesResponseSchema = z.object({
  subscriptions: subscriptionPricesSchema,
});
type GetSubscriptionPricesResponse = z.infer<
  typeof getSubscriptionPricesResponseSchema
>;

export async function getSubscriptionPrices(): ApiResponse<GetSubscriptionPricesResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/prices"),
    getSubscriptionPricesResponseSchema,
  );
}

const getSubscriptionUpdatePricesResponseSchema =
  getSubscriptionPricesResponseSchema.extend({
    caveat: z.boolean(),
  });
type GetSubscriptionUpdatePricesResponse = z.infer<
  typeof getSubscriptionUpdatePricesResponseSchema
>;

export async function getSubscriptionUpdatePrices(): ApiResponse<GetSubscriptionUpdatePricesResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/update/prices"),
    getSubscriptionUpdatePricesResponseSchema,
  );
}

export type SubscriptionPeriod = "monthly" | "annual";
export type SubscriptionPlan = "basic" | "standard" | "premium";

const checkoutUrlResponseSchema = z.object({
  url: z.string(),
});
type CheckoutUrlResponse = z.infer<typeof checkoutUrlResponseSchema>;

export async function getCheckoutLinkForSubscription(
  plan: SubscriptionPlan,
  period: SubscriptionPeriod,
): ApiResponse<CheckoutUrlResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/initiate"),
    checkoutUrlResponseSchema,
    {
      query: { plan, period },
    },
  );
}

export async function getChangePaymentMethodUrl(): ApiResponse<CheckoutUrlResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/payment/change"),
    checkoutUrlResponseSchema,
  );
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
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/subscription/cancel"),
    nullResponse,
    { json: { code, feedback } },
  );
}

export async function undoCancelSubscription(): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint("/subscription/cancel/undo"),
    nullResponse,
  );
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
): ApiResponse<PreviewChangeSubscriptionResponse> {
  return _changeSubscription(
    plan,
    period,
    current_plan,
    current_period,
    true,
  ) as ApiResponse<PreviewChangeSubscriptionResponse>;
}

export function changeSubscription(
  plan: string,
  period: PaymentPeriod,
  current_plan: string,
  current_period: PaymentPeriod,
): ApiResponse<ChangeSubscriptionResponse> {
  return _changeSubscription(
    plan,
    period,
    current_plan,
    current_period,
    false,
  ) as ApiResponse<ChangeSubscriptionResponse>;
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

const getPaymentMethodResponseSchema = z.object({
  card: paymentCardSchema,
});
type GetPaymentMethodResponse = z.infer<typeof getPaymentMethodResponseSchema>;

export async function getPaymentMethod(): ApiResponse<GetPaymentMethodResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/payment"),
    getPaymentMethodResponseSchema,
  );
}

const getNextPaymentResponseSchema = z.object({
  next: priceSchema.nullable(),
});
type GetNextPaymentResponse = z.infer<typeof getNextPaymentResponseSchema>;

export async function getNextPayment(): ApiResponse<GetNextPaymentResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/payment/next"),
    getNextPaymentResponseSchema,
  );
}

const confirmSubscriptionResponseSchema = z.object({
  confirmed: z.boolean(),
});
type ConfirmSubscriptionResponse = z.infer<
  typeof confirmSubscriptionResponseSchema
>;

export async function confirmSubscription(): ApiResponse<ConfirmSubscriptionResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/confirm"),
    confirmSubscriptionResponseSchema,
  );
}

const getComplimentarySubscriptionDetailsResponseSchema = z.object({
  subscription: compedSubscriptionSchema,
  normal_price: priceSchema,
});
type GetComplimentarySubscriptionDetailsResponse = z.infer<
  typeof getComplimentarySubscriptionDetailsResponseSchema
>;

export async function getComplimentarySubscriptionDetails(): ApiResponse<GetComplimentarySubscriptionDetailsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/subscription/comp"),
    getComplimentarySubscriptionDetailsResponseSchema,
  );
}

const acceptComplimentarySubscriptionResponseSchema = z.object({
  url: z.string(),
});
type AcceptComplimentarySubscriptionResponse = z.infer<
  typeof acceptComplimentarySubscriptionResponseSchema
>;

export async function acceptComplimentarySubscription(): ApiResponse<AcceptComplimentarySubscriptionResponse> {
  return await makePostRequest(
    makeApiEndpoint("/subscription/comp/accept"),
    acceptComplimentarySubscriptionResponseSchema,
  );
}

export async function declineComplimentarySubscription(): ApiResponse<null> {
  return await makePostRequest(
    makeApiEndpoint("/subscription/comp/deny"),
    nullResponse,
  );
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
