import {
  AllSwitches,
  Invite,
  PlanType,
  RedditAccount,
  Team,
} from "../model/app-context";
import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

export interface Price {
  value: number;
  currency: string;
}

export interface ApplicationContextResponse {
  email: string;
  email_verified: boolean;
  username: string;
  name: string | null;
  profile_picture: string;
  provider: string;
  teams: Team[];
  invites: Invite[];
  settings: AllSwitches;
  spoofer: boolean | undefined;
  spoofed: boolean | undefined;
  current_plan_info: {
    reddit_accounts: RedditAccount[];
    plan_type: PlanType;
    monthly_post_stats: {
      limit: number;
      scheduled: number;
    };
    reddit_account_connection_limit: number | null;
    post_failure_count: string;
    canceled: boolean;
    next_renew_date: string;
    current_price: Price;
    period: string | null;
    pricing_tier?: string;
  };
}

export async function getApplicationContext(): AsyncApiResponse<ApplicationContextResponse> {
  const response = await runGetRequest(getApiEndpoint("context"));
  return makeApiResponse(response);
}
