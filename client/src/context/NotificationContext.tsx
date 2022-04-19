import { useToast } from "@chakra-ui/react";
import * as React from "react";
import { FiAlertCircle, FiInfo } from "react-icons/fi";
import { Notification } from "../components/Notification";

export enum NotificationType {
  Informational,
  Error,
}

export interface Notification {
  title: string;
  description: string;
  type: NotificationType;
  hasClose: boolean;
  id?: string;
  visible?: boolean;
}

export function generateNotification(
  notification: Notification,
  toast: ReturnType<typeof useToast>,
  autoclose: boolean = true
) {
  toast({
    position: "top-right",
    duration: autoclose ? 10_000 : null,
    render: (props) => (
      <Notification
        title={notification.title}
        content={notification.description}
        icon={buildIcon(notification.type)}
        hasClose={notification.hasClose}
        onClose={props.onClose}
        id={props.id}
      ></Notification>
    ),
  });
}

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
