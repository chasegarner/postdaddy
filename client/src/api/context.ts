import {
  AllSettings,
  Invite,
  RedditAccount,
  RedgifsAccount,
  Team,
  TikTokAccount,
} from "@/model/app-context";
import { PaymentPeriod } from "@/model/subscriptions";
import { runGetRequest } from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface Price {
  amount: number;
  currency: string;
}

interface UserInformation {
  name: string;
  email: string;
  email_verified: boolean;
  profile_picture: string;
  emails: {
    product_offers: boolean;
    product_updates: boolean;
    product_feedback: boolean;
  };
  chat: {
    token: string;
    signature: string;
  };
  settings: AllSettings;
  teams?: Team[];
  invites?: Invite[];
  admin?: boolean;
  spoofer?: boolean;
  spoofed?: boolean;
}

export interface FileStats {
  size: number;
  count: number;
}

export interface RedditPostContext {
  scheduled: number;
  failed: number;
}

interface SocialsContext {
  reddit: {
    accounts: RedditAccount[];
    post_stats: RedditPostContext;
  };
  redgifs?: {
    accounts: RedgifsAccount[];
  };
  tiktok?: {
    accounts: TikTokAccount[];
  };
}

interface SubscriptionTerms {
  plan: {
    value: string;
    downgrade?: boolean;
  };
  period: {
    value: PaymentPeriod;
    downgrade?: boolean;
  };
  pricing_tier?: string;
}

interface CurrentSubscriptionTerms extends SubscriptionTerms {
  billing_date: string;
  end_date: string;
  capped: boolean;
  status:
    | "on_trial"
    | "active"
    | "paused"
    | "past_due"
    | "unpaid"
    | "cancelled"
    | "expired";
  comp?: true;
}

interface SubscriptionInfo {
  current: CurrentSubscriptionTerms | null;
  renewal: SubscriptionTerms | null;
  limits: {
    reddit: {
      accounts: number | null;
      posts: number | null;
    };
    redgifs: {
      accounts: number | null;
    };
    storage_bytes: number | null;
  };
  usage_period: {
    start: string;
    end: string;
  };
  comp?: true;
}

export interface ApplicationData {
  user: UserInformation;
  context: SocialsContext;
  subscription: SubscriptionInfo;
  flags?: string[];
  experiments?: string[];
  features: {
    email_marketing: boolean;
  };
}

export async function getApplicationData(): AsyncApiResponse<ApplicationData> {
  const response = await runGetRequest(getApiEndpoint("context"));
  return makeApiResponse(response);
}

interface GetFileStatsResponse extends GenericSuccessResponse {
  stats: FileStats;
}

export async function getFileStats(): AsyncApiResponse<GetFileStatsResponse> {
  const response = await runGetRequest(getApiEndpoint("usage/files"));
  return makeApiResponse(response);
}

interface GetRedditPostContextResponse extends GenericSuccessResponse {
  post_stats: RedditPostContext;
}

export async function getRedditPostContext(): AsyncApiResponse<GetRedditPostContextResponse> {
  const response = await runGetRequest(
    getApiEndpoint("context/reddit/post_stats"),
  );
  return makeApiResponse(response);
}
