import {
  type GenericSuccessResponse,
  getApiEndpoint,
  runMainApiRequest,
} from "./api";

export interface Price {
  amount: number;
  currency: string;
}

interface Prices {
  annual: Record<string, Price>;
  monthly: Record<string, Price>;
}

export interface SubscriptionFeatures {
  monthly_posts: number | null;
  reddit_accounts: number | null;
  storage_bytes: number | null;
  support: "none" | "basic" | "premium";
}

export type PaymentPeriod = keyof Prices;

export interface SubscriptionPrices {
  prices: Prices;
  sale?: {
    info: {
      title: string;
      description: string;
    };
    prices: Prices;
  };
  features: Record<string, SubscriptionFeatures>;
}

export interface GetSubscriptionPricesResponse extends GenericSuccessResponse {
  subscriptions: SubscriptionPrices;
}

export async function loadPricingData() {
  return await runMainApiRequest<GetSubscriptionPricesResponse>(
    fetch(getApiEndpoint("public/subscription/prices")),
  );
}
