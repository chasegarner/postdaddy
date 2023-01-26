import {
  PaymentPeriod,
  SubscriptionPrices,
  SubscriptionTier,
} from "../model/subscriptions";
import { runGetRequest, runPostRequest, runPutRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getPaymentEndpoint,
  makeApiResponse,
} from "./base";

interface GetSubscriptionPricesResponse extends GenericSuccessResponse {
  subscriptions: SubscriptionPrices;
}

interface GetPaymentIntentResponse extends GenericSuccessResponse {
  subscription_id: string;
  client_secret: string; // aka: payment intent
}

interface PaymentChangeResponse extends GenericSuccessResponse {
  session_id: string;
}

export async function getSubscriptionPrices(): AsyncApiResponse<GetSubscriptionPricesResponse> {
  const response = await runGetRequest(
    getPaymentEndpoint("subscription/prices")
  );
  return makeApiResponse(response);
}

export async function initiatePayment(
  tier: SubscriptionTier,
  period: PaymentPeriod
): AsyncApiResponse<GetPaymentIntentResponse> {
  const response = await runPostRequest(
    getPaymentEndpoint("subscription/initiate"),
    {
      tier,
      period,
    }
  );
  return makeApiResponse(response);
}

export async function cancelSubscription(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getPaymentEndpoint("subscription/cancel")
  );
  return makeApiResponse(response);
}

export async function undoCancelSubscription(): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getPaymentEndpoint("subscription/cancel/undo")
  );
  return makeApiResponse(response);
}

export async function initiatePaymentMethodChange(): AsyncApiResponse<PaymentChangeResponse> {
  const response = await runGetRequest(
    getPaymentEndpoint("subscription/payment/change")
  );
  return makeApiResponse(response);
}

export async function changeSubscription(
  tier: SubscriptionTier,
  period: PaymentPeriod
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(
    getPaymentEndpoint("subscription/modify"),
    {
      tier,
      period,
    }
  );
  return makeApiResponse(response);
}
