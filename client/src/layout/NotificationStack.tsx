import * as React from "react";
import { Box, SlideFade } from "@chakra-ui/react";
import {
  NotificationType,
  useNotificationInfo,
} from "../context/NotificationContext";
import { Notification } from "../components/Notification";
import { FiAlertCircle, FiInfo } from "react-icons/fi";

export const NotificationStack = () => {
  const notificationInfo = useNotificationInfo();
  return (
    <Box
      display={"flex"}
      flexDir={"column-reverse"}
      position={"absolute"}
      right={0}
      zIndex={1000}
    >
      {notificationInfo.state.notifications.map((notification) => {
        return (
          <SlideFade in={notification.visible} offsetX="100px">
            <Notification
              title={notification.title}
              content={notification.description}
              icon={buildIcon(notification.type)}
              hasClose={notification.hasClose}
              onClose={async () => {
                console.log("DISMISS");
                notificationInfo.dispatch({
                  type: "dismiss",
                  id: notification.id!,
                });
                await new Promise((resolve) => setTimeout(resolve, 200));
                console.log("REMOVE");
                notificationInfo.dispatch({
                  type: "remove",
                  id: notification.id!,
                });
              }}
              id={notification.id!}
            ></Notification>
          </SlideFade>
        );
      })}
    </Box>
  );
};

function buildIcon(
  notificationType: NotificationType
): React.ComponentProps<typeof Notification>["icon"] {
  switch (notificationType) {
    case NotificationType.Informational:
      return {
        icon: FiInfo,
        backgroundColor: "blue",
        color: "white",
      };
    case NotificationType.Error:
      return {
        icon: FiAlertCircle,
        backgroundColor: "red",
        color: "white",
      };
  }
}
