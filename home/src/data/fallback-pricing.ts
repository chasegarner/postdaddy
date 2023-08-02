import type { SubscriptionPrices } from "@/scripts/pricing";

export const fallbackSubscriptionPrices: SubscriptionPrices = {
  prices: {
    annual: {
      basic: {
        amount: 15000,
        currency: "usd",
      },
      standard: {
        amount: 30000,
        currency: "usd",
      },
      premium: {
        amount: 50000,
        currency: "usd",
      },
    },
    monthly: {
      basic: {
        amount: 1500,
        currency: "usd",
      },
      standard: {
        amount: 3000,
        currency: "usd",
      },
      premium: {
        amount: 5000,
        currency: "usd",
      },
    },
  },
  features: {
    basic: {
      monthly_posts: 150,
      reddit_accounts: 2,
      storage_bytes: 5000000000,
      support: "basic",
    },
    standard: {
      monthly_posts: 500,
      reddit_accounts: 3,
      storage_bytes: 10000000000,
      support: "basic",
    },
    premium: {
      monthly_posts: 2500,
      reddit_accounts: 10,
      storage_bytes: 25000000000,
      support: "premium",
    },
  },
} as const;
