import { useToast } from "@chakra-ui/react";
import * as React from "react";
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCheckCircle,
  FiInfo,
} from "react-icons/fi";
import { ApiErrorType } from "../api/base";
import { Notification } from "../components/Notification";

export enum NotificationType {
  Informational,
  Error,
  Success,
  Warning,
}

export interface Notification {
  title: string;
  description: string | React.ReactNode;
  type: NotificationType;
  hasClose: boolean;
  id?: string;
  visible?: boolean;
}

export function generateNotification(
  notification: Notification,
  toast: ReturnType<typeof useToast>,
  autoclose: boolean = true,
) {
  toast({
    position: "top-right",
    duration: autoclose ? 7000 : null,
    render: (props) => (
      <Notification
        content={notification.description}
        hasClose={notification.hasClose}
        icon={buildIcon(notification.type)}
        id={props.id}
        onClose={props.onClose}
        title={notification.title}
      />
    ),
  });
}

export function showApiError(
  toast: ReturnType<typeof useToast>,
  title: string,
  error: ApiErrorType,
  autoclose: boolean = true,
) {
  let description: string;
  if (typeof error === "string") {
    description = error;
  } else if (Array.isArray(error)) {
    description = error.join("\n");
  } else if ("type" in error) {
    description = "An unexpected error occurred.";
  } else {
    description = error.error;
  }
  return generateNotification(
    {
      title,
      description,
      type: NotificationType.Error,
      hasClose: true,
    },
    toast,
    autoclose,
  );
}

function buildIcon(
  notificationType: NotificationType,
): React.ComponentProps<typeof Notification>["icon"] {
  switch (notificationType) {
    case NotificationType.Success:
      return {
        icon: FiCheckCircle,
        backgroundColor: "green.400",
        color: "white",
      };
    case NotificationType.Informational:
      return {
        icon: FiInfo,
        backgroundColor: "blue.400",
        color: "white",
      };
    case NotificationType.Warning:
      return {
        icon: FiAlertTriangle,
        backgroundColor: "yellow.400",
        color: "white",
      };
    case NotificationType.Error:
      return {
        icon: FiAlertCircle,
        backgroundColor: "red.500",
        color: "white",
      };
  }
}
