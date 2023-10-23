import { runPostRequest } from "../client";
import { DateRange } from "../utilities/date";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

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

export type UserReferralInfo = {
  user_id: string;
  email_address: string;
  timestamp: string;
  sign_up: {
    using_social: boolean;
    marketing_opt_in: boolean;
    source: string;
    medium?: string;
    campaign?: string;
    term?: string;
    user_agent?: string;
    ip: string;
    language?: string;
    timezone?: string;
    screen_size?: {
      width: number;
      height: number;
      ratio: number;
    };
    location?: {
      continent: string;
      country: string;
      city: string;
      region?: string;
      in_eu: boolean;
      timezone: string;
      is_anonymous: boolean;
      using_proxy: boolean;
      user_type:
        | "business"
        | "cafe"
        | "cellular"
        | "college"
        | "consumer_privacy_network"
        | "content_delivery_network"
        | "government"
        | "hosting"
        | "library"
        | "military"
        | "residential"
        | "router"
        | "school"
        | "search_engine_spider"
        | "traveler";
    };
    initial_email_address: string;
  };
  conversion_considered?: {
    times: number;
    latest_timestamp: string;
  };
  conversion?: {
    timestamp: string;
    // TODO: Standardize these types across the web client codebase
    plan: "basic" | "standard" | "premium";
    period: "monthly" | "annual";
    category: "personal" | "business";
    tier?: "introductory";
  };
  account_deletion?: {
    timestamp: string;
  };
};

type GetReferralsDataResponse = GenericSuccessResponse & {
  results: UserReferralInfo[];
};

export async function getReferralsData(
  filters: ReferralRequestFilters,
): AsyncApiResponse<GetReferralsDataResponse> {
  const response = await runPostRequest(
    getApiEndpoint("admin/internal_analytics/referrals"),
    {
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
  );
  return makeApiResponse(response);
}
