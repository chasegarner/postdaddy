import {
  allSettingsSchema,
  inviteSchema,
  redditAccountSchema,
  redgifsAccountSchema,
  teamSchema,
  tikTokAccountSchema,
} from "@/model/app-context";
import { paymentPeriodSchema } from "@/model/subscriptions";
import { ApiResponse, makeApiEndpoint, makeGetRequest } from "@/api/base";
import { z } from "zod";

export const priceSchema = z.object({
  amount: z.number(),
  currency: z.string(),
});
export type Price = z.infer<typeof priceSchema>;

const userInformationSchema = z.object({
  name: z.string(),
  email: z.string(),
  email_verified: z.boolean(),
  profile_picture: z.string(),
  emails: z.object({
    product_offers: z.boolean(),
    product_updates: z.boolean(),
    product_feedback: z.boolean(),
  }),
  chat: z.object({
    token: z.string(),
    signature: z.string(),
  }),
  settings: allSettingsSchema,
  team: z.array(teamSchema).optional(),
  invites: z.array(inviteSchema).optional(),
  admin: z.boolean().optional(),
  spoofer: z.boolean().optional(),
  spoofed: z.boolean().optional(),
});

const fileStatsSchema = z.object({
  size: z.number(),
  count: z.number(),
});
export type FileStats = z.infer<typeof fileStatsSchema>;

const redditPostContextSchema = z.object({
  scheduled: z.number(),
  failed: z.number(),
});
export type RedditPostContext = z.infer<typeof redditPostContextSchema>;

const socialsContextSchema = z.object({
  reddit: z.object({
    accounts: z.array(redditAccountSchema),
    post_stats: redditPostContextSchema,
  }),
  redgifs: z
    .object({
      accounts: z.array(redgifsAccountSchema),
    })
    .optional(),
  tiktok: z
    .object({
      accounts: z.array(tikTokAccountSchema),
    })
    .optional(),
});

const subscriptionTermsSchema = z.object({
  plan: z.object({
    value: z.string(),
    downgrade: z.boolean().optional(),
  }),
  period: z.object({
    value: paymentPeriodSchema,
    downgrade: z.boolean().optional(),
  }),
  pricing_tier: z.string().optional(),
});

const currentSubscriptionTermsSchema = subscriptionTermsSchema.extend({
  billing_date: z.string(),
  end_date: z.string(),
  capped: z.boolean(),
  status: z.union([
    z.literal("on_trial"),
    z.literal("active"),
    z.literal("paused"),
    z.literal("past_due"),
    z.literal("unpaid"),
    z.literal("cancelled"),
    z.literal("expired"),
  ]),
  comp: z.boolean().optional(),
});

const subscriptionInfoSchema = z.object({
  current: currentSubscriptionTermsSchema.nullable(),
  renewal: subscriptionTermsSchema.nullable(),
  limits: z.object({
    reddit: z.object({
      accounts: z.number().nullable(),
      posts: z.number().nullable(),
    }),
    redgifs: z.object({
      accounts: z.number().nullable(),
    }),
    storage_bytes: z.number().nullable(),
  }),
  usage_period: z.object({
    start: z.string(),
    end: z.string(),
  }),
  comp: z.boolean().optional(),
});

const applicationDataSchema = z.object({
  user: userInformationSchema,
  context: socialsContextSchema,
  subscription: subscriptionInfoSchema,
  flags: z.array(z.string()).nullable(),
  experiments: z.array(z.string()).nullable(),
  features: z.object({
    email_marketing: z.boolean(),
  }),
});
export type ApplicationData = z.infer<typeof applicationDataSchema>;

export async function getApplicationData(): ApiResponse<ApplicationData> {
  return await makeGetRequest(
    makeApiEndpoint("/context"),
    applicationDataSchema,
  );
}

export async function getFileStats(): ApiResponse<FileStats> {
  return await makeGetRequest(makeApiEndpoint("/usage/files"), fileStatsSchema);
}

export async function getRedditPostContext(): ApiResponse<RedditPostContext> {
  return await makeGetRequest(
    makeApiEndpoint("/context/reddit/post_stats"),
    redditPostContextSchema,
  );
}
