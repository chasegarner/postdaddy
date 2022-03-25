import * as React from "react";
import { runGetRequest } from "../utils";

export interface Team {
  name: string;
  id: string;
}

interface SubscriptionLimits {
  maxAllowedRedditAccounts: number;
}

export interface RedditAccount {
  username: string;
  avatar: string;
}

interface LoadUserInfoAction {
  type: "load";
  email: string;
  username: string;
  name: string | null;
  redditAccounts: RedditAccount[];
  teams: Team[];
  planName: string;
  profilePicture: string;
}

type Action = LoadUserInfoAction;
type Dispatch = (action: Action) => void;

interface State {
  email?: string;
  username?: string;
  name?: string;
  redditAccounts?: RedditAccount[];
  teams?: Team[];
  asTeam: string | undefined;
  planName?: string;
  profilePicture?: string;
  limits?: SubscriptionLimits;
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
        email: action.email,
        username: action.username,
        name: action.name === null ? undefined : action.name,
        redditAccounts: action.redditAccounts,
        teams: action.teams,
        planName: action.planName,
        profilePicture: action.profilePicture,
        limits: {
          maxAllowedRedditAccounts: 5,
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
    asTeam: undefined,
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
    "https://api.of-tools-beta.xyz/v1/context",
    team ? { team } : {}
  );

  // Unauthorized if user isn't in team
  const response = await request;
  const data = response.body;
  dispatch({
    type: "load",
    email: data["email"],
    username: data["username"],
    name: data["name"],
    redditAccounts: data["current_plan_info"]["reddit_accounts"],
    teams: data["teams"],
    planName: data["current_plan_info"]["plan_name"],
    profilePicture: data["profile_picture"],
  });
}

export { UserInfoProvider, useUserInfo };
