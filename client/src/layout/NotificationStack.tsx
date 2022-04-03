import * as React from "react";
import { Box, SlideFade } from "@chakra-ui/react";
import {
  NotificationType,
  useNotificationInfo,
} from "../context/NotificationContext";
import { IconInfo, Notification } from "../components/Notification";
import { FiAlertCircle, FiInfo, FiRewind } from "react-icons/fi";

export const NotificationStack = () => {
  const notificationInfo = useNotificationInfo();
  return (
    <Box position={"absolute"} right={0} zIndex={1000}>
      {notificationInfo.state.notifications.map((notification) => {
        return (
          <SlideFade in={true} offsetX="100px">
            {" "}
            <Notification
              title={notification.title}
              content={notification.description}
              icon={buildIcon(notification.type)}
              hasClose={notification.hasClose}
              id={notification.id!}
            ></Notification>
          </SlideFade>
        );
      })}
    </Box>
  );
};

function buildIcon(notificationType: NotificationType): IconInfo {
  switch (notificationType) {
    case NotificationType.Informational:
      return {
        theIcon: FiInfo,
        backgroundColor: "blue",
        color: "white",
      };
    case NotificationType.Error:
      return {
        theIcon: FiAlertCircle,
        backgroundColor: "red",
        color: "white",
      };
  }
  // return {theIcon: FiRewind, backgroundColor: "red", color: "whatsapp.100"}
}
