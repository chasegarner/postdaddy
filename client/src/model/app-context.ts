export type TeamRole = "owner" | "administrator" | "member";

interface Context {
  name: string;
  id: string;
}

export interface Team {
  name: string;
  description: string;
  role: TeamRole;
  id: string;
  contexts: Context[];
}

export interface Invite {
  name: string;
  id: string;
  requestor_name: string;
  requestor_email: string;
  date_invited: string;
}

export interface SubscriptionLimits {
  redditAccountConnectionLimit: number | null;
  monthlyPostStats: {
    limit: number | null;
    scheduled: number;
  };
}

export interface RedditAccount {
  username: string;
  avatar: string;
  link_karma: number;
  comment_karma: number;
  is_verified: boolean;
  is_suspended: boolean;
  date_created: string;
  score: string;
  last_updated: string;
}

export type ViewMode = "list" | "calendar";

export interface Switches {
  has_seen_alpha_banner: boolean;
}

export interface Settings {
  use_24_hour_time: boolean;
  timezone: string | null;
  link_to_old_reddit: boolean;
  color_mode: "system" | "light" | "dark";
}

export type AllSettings = Switches & Settings;

export type PlanType =
  | "none"
  | "basic"
  | "premium"
  | "unlimited"
  | "team-none"
  | "business"
  | "enterprise";

export interface DebugSettings {
  subscription: PlanType;
}
