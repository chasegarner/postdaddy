import { AllSwitches, Invite, RedditAccount, Team } from "../model/app-context";
import { PaymentPeriod, SubscriptionPlan } from "../model/subscriptions";
import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

export interface Price {
  value: number;
  currency: string;
}

interface UserInformation {
  name: string;
  email: string;
  email_verified: boolean;
  profile_picture: string;
  settings: AllSwitches;
  teams?: Team[];
  invites?: Invite[];
  spoofer?: boolean;
  spoofed?: boolean;
}

interface InnerContext {
  reddit: {
    accounts: RedditAccount[];
    post_stats: {
      scheduled: number;
      failed: string;
    };
  };
  file_stats: {
    size: number;
    count: number;
  };
}

interface SubscriptionInfo {
  plan_type: SubscriptionPlan | "none";
  canceled: boolean;
  next_renew_date: string;
  current_price: Price;
  period: PaymentPeriod;
  limits: {
    reddit: {
      accounts: number | null;
      posts: number | null;
    };
  };
  pricing_tier?: string;
}

export interface ApplicationContext {
  user: UserInformation;
  context: InnerContext;
  subscription: SubscriptionInfo;
}

export async function getApplicationContext(): AsyncApiResponse<ApplicationContext> {
  const response = await runGetRequest(getApiEndpoint("context"));
  return makeApiResponse(response);
}
