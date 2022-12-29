import * as React from "react";
import request from "superagent";
import { AsyncApiResponse } from "../api/base";
import {
  ApplicationContextResponse,
  getApplicationContext,
} from "../api/context";
import {
  AllSwitches,
  Invite,
  PlanType,
  RedditAccount,
  SubscriptionLimits,
  Team,
} from "../model/app-context";
import { NoDataError, runGetRequest } from "../utils";

// TODO: There should be some error handling in here.

interface LoadUserInfoAction {
  type: "load";
  email: string;
  emailVerified: boolean;
  username: string;
  name: string | null;
  spoofer?: boolean;
  spoofed?: boolean;
  settings: AllSwitches;
  redditAccounts: RedditAccount[];
  teams: Team[];
  invites: Invite[];
  planType: PlanType;
  profilePicture: string;
  provider: string;
  redditAccountConnectionLimit: number | null;
  postFailureCount: string;
  monthlyPostStats: {
    limit: number;
    scheduled: number;
  };
  subscriptionCanceled: boolean;
  nextRenewDate: string;
  currentPrice: string;
  period: string;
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
    provider?: string;
    teams?: Team[];
    invites?: Invite[];
    settings?: AllSwitches;
    spoofer?: boolean;
    spoofed?: boolean;
  };
  activeTeam: string | undefined;
  currentPlan: {
    limits?: SubscriptionLimits;
    planType?: PlanType;
    redditAccounts?: RedditAccount[];
    postFailureCount?: string;
    subscriptionCanceled?: boolean;
    nextRenewDate?: string;
    currentPrice?: string;
    period?: string;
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
          provider: action.provider,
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
          subscriptionCanceled: action.subscriptionCanceled,
          nextRenewDate: action.nextRenewDate,
          currentPrice: action.currentPrice,
          period: action.period,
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

function useDatePreferences() {
  const userInfo = useUserInfo();
  const settings = userInfo.state.userInfo.settings;

  if (!settings) {
    throw new Error("Settings not initialized yet");
  }

  return {
    timezone: settings.timezone ?? undefined,
    use24HourTime: settings.use_24_hour_time,
  };
}

export async function reloadUserInfo(
  dispatch: Dispatch,
  reloadPage: boolean = false,
  onFail?: () => void
): AsyncApiResponse<ApplicationContextResponse> {
  if (reloadPage) {
    dispatch({
      type: "reload",
    });
  }

  const [success, response, code] = await getApplicationContext();

  if (!success) {
    if (reloadPage) {
      onFail?.();
      dispatch({
        type: "undo-reload",
      });
    }
    return [false, response, code];
  }

  const data = response;
  const loadAction: LoadUserInfoAction = {
    type: "load",
    email: data.email,
    emailVerified: data.email_verified,
    spoofer: data.spoofer,
    spoofed: data.spoofed,
    username: data.username,
    name: data.name,
    redditAccounts: data.current_plan_info.reddit_accounts,
    teams: data.teams,
    invites: data.invites,
    planType: data.current_plan_info.plan_type,
    profilePicture: data.profile_picture,
    provider: data.provider,
    redditAccountConnectionLimit:
      data.current_plan_info.reddit_account_connection_limit,
    monthlyPostStats: data.current_plan_info.monthly_post_stats,
    postFailureCount: data.current_plan_info.post_failure_count,
    settings: data.settings,
    subscriptionCanceled: data.current_plan_info.canceled,
    nextRenewDate: data.current_plan_info.next_renew_date,
    currentPrice: data.current_plan_info.current_price,
    period: data.current_plan_info.period ?? "",
  };
  dispatch(loadAction);

  return [true, response, code];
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

export { UserInfoProvider, useUserInfo, useDatePreferences };
