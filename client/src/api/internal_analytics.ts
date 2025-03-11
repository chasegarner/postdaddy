import { z } from "zod";
import { DateRange } from "@/utilities/date";
import { ApiResponse, makeApiEndpoint, makePostRequest } from "@/api/base";

export interface ReferralRequestFilters {
  range: DateRange;
  source?: string;
  status?: "lead" | "conversion";
  conversion_considered?: boolean;
  campaigns?: string[];
  mediums?: string[];
  countries?: string[];
  continents?: string[];
}

const userReferralInfoSchema = z.object({
  user_id: z.string(),
  email_address: z.string(),
  timestamp: z.string(),
  sign_up: z.object({
    using_social: z.boolean(),
    marketing_opt_in: z.boolean(),
    source: z.string(),
    medium: z.string().optional(),
    campaign: z.string().optional(),
    term: z.string().optional(),
    user_agent: z.string().optional(),
    ip: z.string(),
    language: z.string().optional(),
    timezone: z.string().optional(),
    screen_size: z
      .object({
        width: z.number(),
        height: z.number(),
        ratio: z.number(),
      })
      .optional(),
    location: z
      .object({
        continent: z.string(),
        country: z.string(),
        city: z.string(),
        region: z.string().optional(),
        in_eu: z.boolean(),
        timezone: z.string(),
        is_anonymous: z.boolean(),
        using_proxy: z.boolean(),
        user_type: z.union([
          z.literal("business"),
          z.literal("cafe"),
          z.literal("cellular"),
          z.literal("college"),
          z.literal("consumer_privacy_network"),
          z.literal("content_delivery_network"),
          z.literal("government"),
          z.literal("hosting"),
          z.literal("library"),
          z.literal("military"),
          z.literal("residential"),
          z.literal("router"),
          z.literal("school"),
          z.literal("search_engine_spider"),
          z.literal("traveler"),
        ]),
      })
      .optional(),
    initial_email_address: z.string(),
  }),
  conversion_considered: z
    .object({
      times: z.number(),
      latest_timestamp: z.string(),
    })
    .optional(),
  conversion: z
    .object({
      timestamp: z.string(),
      // TODO: Standardize these types across the web client codebase
      plan: z.union([
        z.literal("basic"),
        z.literal("standard"),
        z.literal("premium"),
      ]),
      period: z.union([z.literal("monthly"), z.literal("annual")]),
      category: z.union([z.literal("personal"), z.literal("business")]),
      tier: z.literal("introductory").optional(),
    })
    .optional(),
  account_deletion: z
    .object({
      timestamp: z.string(),
    })
    .optional(),
});

export type UserReferralInfo = z.infer<typeof userReferralInfoSchema>;

const getReferralsDataResponseSchema = z.object({
  results: z.array(userReferralInfoSchema),
});
type GetReferralsDataResponse = z.infer<typeof getReferralsDataResponseSchema>;

export async function getReferralsData(
  filters: ReferralRequestFilters,
): ApiResponse<GetReferralsDataResponse> {
  return await makePostRequest(
    makeApiEndpoint("/admin/internal_analytics/referrals"),
    getReferralsDataResponseSchema,
    {
      json: {
        start_date: filters.range.start,
        end_date: filters.range.end,
        source: filters.source,
        status: filters.status,
        conversion_considered: filters.conversion_considered,
        campaigns: filters.campaigns,
        mediums: filters.mediums,
        countries: filters.countries,
        continents: filters.continents,
      },
    },
  );
}
