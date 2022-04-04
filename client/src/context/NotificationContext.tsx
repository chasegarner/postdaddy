import * as React from "react";

let CURRENT_ID = 0;

interface PushNotificationAction {
  type: "push";
  notification: Notification;
}

interface DismissNotificationAction {
  type: "dismiss";
  id: string;
}

type Action = PushNotificationAction | DismissNotificationAction;
type Dispatch = (action: Action) => void;

export enum NotificationType {
  Informational,
  Error,
}

interface Notification {
  title: string;
  description: string;
  type: NotificationType;
  hasClose: boolean;
  id?: string;
}

interface State {
  notifications: Notification[];
}

interface NotificationContextProvider {
  children: React.ReactNode;
}

const NotificationContext = React.createContext<
  { state: State; dispatch: Dispatch } | undefined
>(undefined);

function notificationInfoReducer(state: State, action: Action): State {
  switch (action.type) {
    case "push": {
      if (action.notification.id === undefined) {
        action.notification.id = CURRENT_ID.toString();
        ++CURRENT_ID;
      }
      return {
        notifications: [...state.notifications, action.notification],
      };
    }
    case "dismiss": {
      return {
        notifications: state.notifications.filter(
          (notification) => notification.id != action.id
        ),
      };
    }
    default: {
      return state;
      //throw new Error(`Unhandled action type: ${action.type}`);
    }
  }
}

function NotificationContextProvider({
  children,
}: NotificationContextProvider) {
  const [state, dispatch] = React.useReducer(notificationInfoReducer, {
    notifications: [],
  });
  // NOTE: you *might* need to memoize this value
  // Learn more in http://kcd.im/optimize-context
  const value = { state, dispatch };
  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

function useNotificationInfo() {
  const context = React.useContext(NotificationContext);
  if (context === undefined) {
    throw new Error(
      "useNotificationInfo must be used within a NotificationContextProvider"
    );
  }
  return context;
}

export { NotificationContextProvider, useNotificationInfo };
