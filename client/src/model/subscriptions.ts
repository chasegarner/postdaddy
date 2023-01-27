interface PlanPrices {
  personal: number;
  premium: number;
  small_business: number;
  enterprise: number;
}

export type SubscriptionPlan = keyof PlanPrices;

export interface Prices {
  annual: PlanPrices;
  monthly: PlanPrices;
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
}
