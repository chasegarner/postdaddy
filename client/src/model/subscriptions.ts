interface Price {
  amount: number;
  currency: string;
}

export interface Prices {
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

export interface PaymentCard {
  brand: string;
  last_4: string;
  exp_month: number;
  exp_year: number;
}

export interface CompedSubscription {
  plan: string;
  period: PaymentPeriod;
  features: SubscriptionFeatures;
}
