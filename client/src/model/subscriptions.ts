import { z } from "zod";

// TODO: This is repeated in "context.ts"
const priceSchema = z.object({
  amount: z.number(),
  currency: z.string(),
});
type Price = z.infer<typeof priceSchema>;

const pricesSchema = z.object({
  annual: z.record(priceSchema),
  monthly: z.record(priceSchema),
});
export type Prices = z.infer<typeof pricesSchema>;

const subscriptionFeaturesSchema = z.object({
  monthly_posts: z.number().nullable(),
  reddit_accounts: z.number().nullable(),
  storage_bytes: z.number().nullable(),
  support: z.union([
    z.literal("none"),
    z.literal("basic"),
    z.literal("premium"),
  ]),
});
export type SubscriptionFeatures = z.infer<typeof subscriptionFeaturesSchema>;

export const paymentPeriodSchema = z.union([
  z.literal("annual"),
  z.literal("monthly"),
]);
export type PaymentPeriod = z.infer<typeof paymentPeriodSchema>;

export const subscriptionPricesSchema = z.object({
  prices: pricesSchema,
  sale: z
    .object({
      info: z.object({
        title: z.string(),
        description: z.string(),
      }),
      prices: pricesSchema,
    })
    .optional(),
  features: z.record(subscriptionFeaturesSchema),
});
export type SubscriptionPrices = z.infer<typeof subscriptionPricesSchema>;

export const paymentCardSchema = z.object({
  brand: z.string(),
  last_4: z.string(),
  exp_month: z.number(),
  exp_year: z.number(),
});
export type PaymentCard = z.infer<typeof paymentCardSchema>;

export const compedSubscriptionSchema = z.object({
  plan: z.string(),
  period: paymentPeriodSchema,
  features: subscriptionFeaturesSchema,
});
export type CompedSubscription = z.infer<typeof compedSubscriptionSchema>;
