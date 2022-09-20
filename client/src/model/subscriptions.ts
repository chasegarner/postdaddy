interface TierPrices {
  personal: number;
  premium: number;
  small_business: number;
  enterprise: number;
}

export interface Prices {
  annual: TierPrices;
  monthly: TierPrices;
}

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
