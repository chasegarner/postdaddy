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
  // use_24_hour_time: boolean;
  // timezone: string | null;
  color_mode: "system" | "light" | "dark";
}

export interface TimeSettings {
  use_24_hour_time: boolean;
  timezone: string | null;
  first_day_of_week: string | null;
}

export interface ContentSettings {
  show_nsfw_in_autocomplete: boolean;
  use_safe_browsing: boolean;
  allow_nsfw_content_in_inspiration_view: boolean;
  link_to_old_reddit: boolean;
}

export type AllSettings = Settings & TimeSettings & ContentSettings;
export type AllSwitches = Switches & AllSettings;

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
