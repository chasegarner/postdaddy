import {
  PaymentPeriod,
  SubscriptionPrices,
  SubscriptionTier,
} from "../model/subscriptions";
import { runGetRequest, runPostRequest } from "../utils";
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

export async function getSubscriptionPrices(): AsyncApiResponse<GetSubscriptionPricesResponse> {
  const response = await runGetRequest(
    getPaymentEndpoint("subscription/prices")
  );
  return makeApiResponse(response);
}

export async function getPaymentIntent(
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
