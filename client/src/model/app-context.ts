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
  // score: string;
  last_updated: string;
  linked: boolean;
}

export interface RedgifsAccount {
  username: string;
  avatar: string;
  url: string;
  verified: boolean;
  expired: boolean;
  authorized: boolean;
}

export interface TikTokAccount {
  id: string;
  name: string;
  avatar: string;
  url: string;
  verified: boolean;
  expired: boolean;
  authorized: boolean;
}

export type ViewMode = "list" | "calendar";

export interface Settings {
  // use_24_hour_time: boolean;
  // timezone: string | null;
  color_mode: "system" | "light" | "dark";
}

export interface TimeSettings {
  use_24_hour_time: boolean;
  timezone: string | null;
  first_day: "sunday" | "monday";
}

export interface ContentSettings {
  show_nsfw_in_autocomplete: boolean;
  censor_nsfw: boolean;
  link_to_old_reddit: boolean;
}

export type AllSettings = Settings & TimeSettings & ContentSettings;

export type ThirdPartyUploadProvider = "imgur" | "redgifs" | "imgvault";
