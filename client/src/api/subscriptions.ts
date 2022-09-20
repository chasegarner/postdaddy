import { SubscriptionPrices } from "../model/subscriptions";
import { runGetRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getPaymentEndpoint,
  makeApiResponse,
} from "./base";

interface GetSubscriptionPricesResponse extends GenericSuccessResponse {
  subscriptions: SubscriptionPrices;
}

export async function getSubscriptionPrices(): AsyncApiResponse<GetSubscriptionPricesResponse> {
  const response = await runGetRequest(
    getPaymentEndpoint("subscription/prices")
  );
  return makeApiResponse(response);
}
