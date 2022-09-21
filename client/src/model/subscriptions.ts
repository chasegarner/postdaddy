interface TierPrices {
  personal: number;
  premium: number;
  small_business: number;
  enterprise: number;
}

export type SubscriptionTier = keyof TierPrices;

export interface Prices {
  annual: TierPrices;
  monthly: TierPrices;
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
