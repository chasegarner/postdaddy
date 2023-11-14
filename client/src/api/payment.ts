import { runGetRequest } from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export type SubscriptionPeriod = "monthly" | "annual";
export type SubscriptionPlan = "basic" | "standard" | "premium";

type GetCheckoutLinkForSubscriptionResponse = GenericSuccessResponse & {
  url: string;
};

export async function getCheckoutLinkForSubscription(
  plan: SubscriptionPlan,
  period: SubscriptionPeriod,
): AsyncApiResponse<GetCheckoutLinkForSubscriptionResponse> {
  const response = await runGetRequest(
    getApiEndpoint("subscription/initiate"),
    {
      plan,
      period,
    },
  );
  return makeApiResponse(response);
}
