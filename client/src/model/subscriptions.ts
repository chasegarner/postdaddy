interface Price {
  amount: number;
  currency: string;
}

export interface Prices {
  annual: Record<string, Price>;
  monthly: Record<string, Price>;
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
