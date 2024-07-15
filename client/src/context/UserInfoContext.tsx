import * as React from "react";
import { AsyncApiResponse } from "../api/base";
import {
  ApplicationContext,
  RedditPostContext,
  getApplicationContext,
  getRedditPostContext,
} from "../api/context";

interface LoadUserInfoAction {
  type: "load";
  context: ApplicationContext;
}

interface ReloadRedditPostContextAction {
  type: "reddit-posts";
  context: RedditPostContext;
}

interface ReloadPageAction {
  type: "reload";
}

interface UndoReloadPageAction {
  type: "undo-reload";
}

interface LogoutAction {
  type: "logout";
}

type Action =
  | LoadUserInfoAction
  | ReloadRedditPostContextAction
  | ReloadPageAction
  | UndoReloadPageAction
  | LogoutAction;
type Dispatch = (action: Action) => void;

export interface ApplicationState {
  context: ApplicationContext | undefined;
  activeTeam: string | undefined;
  loggedIn: boolean;
}

interface UserInfoProvider {
  children: React.ReactNode;
}

const UserInfoContext = React.createContext<
  { state: ApplicationState; dispatch: Dispatch } | undefined
>(undefined);

function userInfoReducer(
  state: ApplicationState,
  action: Action,
): ApplicationState {
  switch (action.type) {
    case "load": {
      return {
        ...state,
        context: action.context,
        loggedIn: true,
      };
    }
    case "reddit-posts": {
      return {
        ...state,
        context: {
          ...state.context!,
          context: {
            ...state.context!.context,
            reddit: {
              ...state.context!.context.reddit,
              post_stats: action.context,
            },
          },
        },
      };
    }
    case "reload": {
      return {
        ...state,
        loggedIn: false,
      };
    }
    case "undo-reload": {
      return {
        ...state,
        loggedIn: true,
      };
    }
    case "logout": {
      return {
        ...state,
        loggedIn: false,
      };
    }
  }
}

function UserInfoProvider({ children }: UserInfoProvider) {
  const [state, dispatch] = React.useReducer(userInfoReducer, {
    activeTeam: undefined,
    context: undefined,
    loggedIn: false,
  });
  const value = React.useMemo(() => ({ state, dispatch }), [state, dispatch]);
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

export function useApplicationContext() {
  const userInfo = useUserInfo();

  const context = userInfo.state.context;

  if (context === undefined) {
    throw new Error("Context not yet initialized");
  }

  return context;
}

export function useLoggedIn() {
  const userInfo = useUserInfo();

  const logout = () => {
    userInfo.dispatch({ type: "logout" });
  };

  return {
    loggedIn: userInfo.state.loggedIn,
    logoutUi: logout,
  };
}

function useDatePreferences() {
  const userInfo = useUserInfo();

  if (!userInfo.state.context) {
    throw new Error("Settings not initialized yet");
  }

  const settings = userInfo.state.context.user.settings;

  return {
    timezone: settings.timezone ?? undefined,
    use24HourTime: settings.use_24_hour_time,
    firstDay: settings.first_day,
  };
}

type ReloadUserContextParams = {
  reloadPage?: boolean;
  onFail?: () => void;
};

export function useReloadApplicationState() {
  const { dispatch } = useUserInfo();
  return async ({ reloadPage = false, onFail }: ReloadUserContextParams = {}) =>
    await reloadApplicationState(dispatch, reloadPage, onFail);
}

async function reloadApplicationState(
  dispatch: Dispatch,
  reloadPage = false,
  onFail?: () => void,
): AsyncApiResponse<ApplicationContext> {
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
    context: data,
  };
  dispatch(loadAction);

  return [true, response, code];
}

export function useReloadRedditPostContext() {
  const { dispatch } = useUserInfo();
  return async () => await reloadRedditPostContext(dispatch);
}

async function reloadRedditPostContext(
  dispatch: Dispatch,
): AsyncApiResponse<RedditPostContext> {
  const [success, response, code] = await getRedditPostContext();

  if (!success) {
    return [false, response, code];
  }

  const loadAction: ReloadRedditPostContextAction = {
    type: "reddit-posts",
    context: response.post_stats,
  };
  dispatch(loadAction);

  return [true, response.post_stats, code];
}

export function hasUserMaxxedRedditConnections(context: ApplicationContext) {
  const numberOfConnectedRedditAccounts =
    context.context.reddit.accounts.length;
  const redditAccountConnectionLimit =
    context.subscription.limits.reddit.accounts;

  const accountsMaxed =
    redditAccountConnectionLimit === null
      ? false
      : numberOfConnectedRedditAccounts >= redditAccountConnectionLimit;

  return {
    numberOfConnectedRedditAccounts,
    redditAccountConnectionLimit,
    accountsMaxed,
  };
}

export function hasUserMaxxedRedgifsConnections(context: ApplicationContext) {
  const numberOfConnectedRedgifsAccounts =
    context.context.redgifs?.accounts.length ?? 0;
  const redgifsAccountConnectionLimit =
    context.subscription.limits.redgifs.accounts;

  const accountsMaxed =
    redgifsAccountConnectionLimit === null
      ? false
      : numberOfConnectedRedgifsAccounts >= redgifsAccountConnectionLimit;

  return {
    numberOfConnectedRedgifsAccounts,
    redgifsAccountConnectionLimit,
    accountsMaxed,
  };
}

export function hasSubscription(context: ApplicationContext) {
  return context.subscription.current !== null;
}

export function hasBestSubscription(context: ApplicationContext) {
  return context.subscription.current?.capped === true;
}

export function hasUnlimitedPosts(context: ApplicationContext) {
  return context.subscription.limits.reddit.posts === null;
}

export function hasUnlimitedLinkedAccounts(context: ApplicationContext) {
  return context.subscription.limits.reddit.accounts === null;
}

export function hasPendingInvites(context: ApplicationContext) {
  return context.user.invites !== undefined && context.user.invites.length > 0;
}

export function getInviteCount(context: ApplicationContext) {
  return context.user.invites === undefined ? 0 : context.user.invites.length;
}

export { UserInfoProvider, useUserInfo, useDatePreferences };
