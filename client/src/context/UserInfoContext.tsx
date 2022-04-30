import * as React from "react";
import { runGetRequest } from "../utils";

// TODO: There should be some error handling in here.

export interface Team {
  name: string;
  id: string;
}

interface SubscriptionLimits {
  redditAccountConnectionLimit: number;
  monthlyPostStats: {
    limit: number;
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

export interface Settings {
  use_24_hour_time: boolean;
  default_view: ViewMode;
}

interface LoadUserInfoAction {
  type: "load";
  email: string;
  username: string;
  name: string | null;
  settings: Settings;
  redditAccounts: RedditAccount[];
  teams: Team[];
  planName: string;
  profilePicture: string;
  redditAccountConnectionLimit: number;
  monthlyPostStats: {
    limit: number;
    scheduled: number;
  };
}

type Action = LoadUserInfoAction;
type Dispatch = (action: Action) => void;

interface State {
  userInfo: {
    email?: string;
    username?: string;
    name?: string;
    profilePicture?: string;
    teams?: Team[];
    settings?: Settings;
  };
  activeTeam: string | undefined;
  currentPlan: {
    limits?: SubscriptionLimits;
    planName?: string;
    redditAccounts?: RedditAccount[];
  };
}

interface UserInfoProvider {
  children: React.ReactNode;
}

const UserInfoContext = React.createContext<
  { state: State; dispatch: Dispatch } | undefined
>(undefined);

function userInfoReducer(state: State, action: LoadUserInfoAction): State {
  switch (action.type) {
    case "load": {
      return {
        ...state,
        userInfo: {
          email: action.email,
          username: action.username,
          name: action.name === null ? undefined : action.name,
          teams: action.teams,
          profilePicture: action.profilePicture,
          settings: action.settings,
        },
        currentPlan: {
          planName: action.planName,
          redditAccounts: action.redditAccounts,
          limits: {
            redditAccountConnectionLimit: action.redditAccountConnectionLimit,
            monthlyPostStats: action.monthlyPostStats,
          },
        },
      };
    }
    default: {
      throw new Error(`Unhandled action type: ${action.type}`);
    }
  }
}

function UserInfoProvider({ children }: UserInfoProvider) {
  const [state, dispatch] = React.useReducer(userInfoReducer, {
    activeTeam: undefined,
    userInfo: {},
    currentPlan: {},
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

export async function reloadUserInfo(dispatch: Dispatch, team?: string) {
  const request = runGetRequest(
    `https://api.${SERVICE_URL}/v1/context`,
    team ? { team } : {}
  );

  // Unauthorized if user isn't in team
  const response = await request;
  const data = response.body;
  const loadAction: LoadUserInfoAction = {
    type: "load",
    email: data["email"],
    username: data["username"],
    name: data["name"],
    redditAccounts: data["current_plan_info"]["reddit_accounts"],
    teams: data["teams"],
    planName: data["current_plan_info"]["plan_name"],
    profilePicture: data["profile_picture"],
    redditAccountConnectionLimit:
      data["current_plan_info"]["reddit_account_connection_limit"],
    monthlyPostStats: data["current_plan_info"]["monthly_post_stats"],
    settings: data["settings"],
  };
  dispatch(loadAction);
}

export { UserInfoProvider, useUserInfo };
