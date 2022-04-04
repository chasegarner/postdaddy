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

interface RemoveNotificationAction {
  type: "remove";
  id: string;
}

type Action =
  | PushNotificationAction
  | DismissNotificationAction
  | RemoveNotificationAction;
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
  visible?: boolean;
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
        action.notification.visible = true;
      }
      return {
        notifications: [...state.notifications, action.notification],
      };
    }
    case "dismiss": {
      return {
        notifications: state.notifications.map((notification) => {
          if (action.id === notification.id) {
            console.log(action);
            return {
              ...notification,
              visible: false,
            };
          }
          return notification;
        }),
      };
    }
    case "remove": {
      return {
        notifications: state.notifications.filter(
          (notification) => notification.id != action.id
        ),
      };
    }
    default: {
      return state;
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
