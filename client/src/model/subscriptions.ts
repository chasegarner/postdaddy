interface Price {
  amount: number;
  currency: string;
}

interface PlanPrices {
  personal: Price;
  premium: Price;
  small_business: Price;
  enterprise: Price;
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

export interface PaymentCard {
  brand: string;
  last_4: string;
  exp_month: number;
  exp_year: number;
}
