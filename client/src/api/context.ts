import { AllSwitches, Invite, RedditAccount, Team } from "../model/app-context";
import { PaymentPeriod, SubscriptionPlan } from "../model/subscriptions";
import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

export interface Price {
  amount: number;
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

interface SubscriptionTerms {
  plan: SubscriptionPlan | "none-personal" | "none-team";
  period: PaymentPeriod;
  pricing_tier?: string;
}

interface CurrentSubscriptionTerms extends SubscriptionTerms {
  billing_date: string;
  end_date: string;
}

interface SubscriptionInfo {
  current: CurrentSubscriptionTerms;
  renewal: SubscriptionTerms | null;
  limits: {
    reddit: {
      accounts: number | null;
      posts: number | null;
    };
    storage_bytes: number | null;
  };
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
