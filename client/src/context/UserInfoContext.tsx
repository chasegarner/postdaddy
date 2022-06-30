import * as React from "react";
import request from "superagent";
import { runGetRequest } from "../utils";

// TODO: There should be some error handling in here.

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

interface SubscriptionLimits {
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

type PlanType =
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

interface LoadUserInfoAction {
  type: "load";
  email: string;
  emailVerified: boolean;
  username: string;
  name: string | null;
  spoofer?: boolean;
  spoofed?: boolean;
  settings: AllSettings;
  redditAccounts: RedditAccount[];
  teams: Team[];
  invites: Invite[];
  planType: PlanType;
  profilePicture: string;
  redditAccountConnectionLimit: number;
  postFailureCount: string;
  monthlyPostStats: {
    limit: number;
    scheduled: number;
  };
}

interface ReloadPageAction {
  type: "reload";
}

interface UndoReloadPageAction {
  type: "undo-reload";
}

type Action = LoadUserInfoAction | ReloadPageAction | UndoReloadPageAction;
type Dispatch = (action: Action) => void;

export interface UserState {
  userInfo: {
    email?: string;
    emailVerified?: boolean;
    username?: string;
    name?: string;
    profilePicture?: string;
    teams?: Team[];
    invites?: Invite[];
    settings?: AllSettings;
    spoofer?: boolean;
    spoofed?: boolean;
  };
  activeTeam: string | undefined;
  currentPlan: {
    limits?: SubscriptionLimits;
    planType?: PlanType;
    redditAccounts?: RedditAccount[];
    postFailureCount?: string;
  };
  ready: boolean;
}

interface UserInfoProvider {
  children: React.ReactNode;
}

const UserInfoContext = React.createContext<
  { state: UserState; dispatch: Dispatch } | undefined
>(undefined);

function userInfoReducer(state: UserState, action: Action): UserState {
  switch (action.type) {
    case "load": {
      return {
        ...state,
        userInfo: {
          email: action.email,
          emailVerified: action.emailVerified,
          username: action.username,
          name: action.name === null ? undefined : action.name,
          teams: action.teams,
          invites: action.invites,
          profilePicture: action.profilePicture,
          settings: action.settings,
          spoofer: action.spoofer,
          spoofed: action.spoofed,
        },
        currentPlan: {
          planType: action.planType,
          redditAccounts: action.redditAccounts,
          postFailureCount: action.postFailureCount,
          limits: {
            redditAccountConnectionLimit: action.redditAccountConnectionLimit,
            monthlyPostStats: action.monthlyPostStats,
          },
        },
        ready: true,
      };
    }
    case "reload": {
      return {
        ...state,
        ready: false,
      };
    }
    case "undo-reload": {
      return {
        ...state,
        ready: true,
      };
    }
  }
}

function UserInfoProvider({ children }: UserInfoProvider) {
  const [state, dispatch] = React.useReducer(userInfoReducer, {
    activeTeam: undefined,
    userInfo: {},
    currentPlan: {},
    ready: false,
  });
  // NOTE: you *might* need to memoize this value
  // Learn more in http://kcd.im/optimize-context
  const value = { state, dispatch };
  return (
    <UserInfoContext.Provider value={value}>
      {children}
    </UserInfoContext.Provider>
  );
}

function useUserInfo() {
  const context = React.useContext(UserInfoContext);
  if (context === undefined) {
    throw new Error("useUserInfo must be used within a UserInfoProvider");
  }
  return context;
}

export async function reloadUserInfo(
  dispatch: Dispatch,
  reloadPage: boolean = false,
  onFail?: () => void
): Promise<[boolean, request.Response]> {
  if (reloadPage) {
    dispatch({
      type: "reload",
    });
  }

  const request = runGetRequest(`https://api.${SERVICE_URL}/v1/context`);

  // Unauthorized if user isn't in team
  const response = await request;

  if (response.status !== 200) {
    if (reloadPage) {
      onFail?.();
      dispatch({
        type: "undo-reload",
      });
    }
    return [false, response];
  }

  const data = response.body;
  const loadAction: LoadUserInfoAction = {
    type: "load",
    email: data["email"],
    emailVerified: data["email_verified"],
    spoofer: data["spoofer"],
    spoofed: data["spoofed"],
    username: data["username"],
    name: data["name"],
    redditAccounts: data["current_plan_info"]["reddit_accounts"],
    teams: data["teams"],
    invites: data["invites"],
    planType: data["current_plan_info"]["plan_type"],
    profilePicture: data["profile_picture"],
    redditAccountConnectionLimit:
      data["current_plan_info"]["reddit_account_connection_limit"],
    monthlyPostStats: data["current_plan_info"]["monthly_post_stats"],
    postFailureCount: data["current_plan_info"]["post_failure_count"],
    settings: data["settings"],
  };
  dispatch(loadAction);

  return [true, response];
}

export function hasUserMaxxedRedditConnections(state: UserState) {
  const numberOfConnectedRedditAccounts =
    state.currentPlan.redditAccounts?.length;
  const redditAccountConnectionLimit =
    state.currentPlan.limits?.redditAccountConnectionLimit;

  const accountsMaxed =
    numberOfConnectedRedditAccounts !== undefined &&
    redditAccountConnectionLimit === null
      ? false
      : numberOfConnectedRedditAccounts !== undefined &&
        redditAccountConnectionLimit !== undefined &&
        redditAccountConnectionLimit !== null &&
        numberOfConnectedRedditAccounts >= redditAccountConnectionLimit;

  return {
    numberOfConnectedRedditAccounts,
    redditAccountConnectionLimit,
    accountsMaxed,
  };
}

export function hasBestSubscription(state: UserState) {
  return (
    state.currentPlan.planType === "premium" ||
    state.currentPlan.planType === "unlimited"
  );
}

export function hasPersonalSubscription(state: UserState) {
  return (
    state.currentPlan.planType === "basic" ||
    state.currentPlan.planType === "premium"
  );
}

export function hasUnlimitedPosts(state: UserState) {
  return (
    state.currentPlan.limits !== undefined &&
    state.currentPlan.limits.monthlyPostStats.limit === undefined
  );
}

export function hasUnlimitedLinkedAccounts(state: UserState) {
  return (
    state.currentPlan.limits !== undefined &&
    state.currentPlan.limits.redditAccountConnectionLimit === undefined
  );
}

export function hasPendingInvites(state: UserState) {
  return (
    state.userInfo.invites !== undefined && state.userInfo.invites.length > 0
  );
}

export function getInviteCount(state: UserState) {
  return state.userInfo.invites !== undefined
    ? state.userInfo.invites.length
    : 0;
}

export { UserInfoProvider, useUserInfo };
