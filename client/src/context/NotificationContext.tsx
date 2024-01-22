import { UseToastOptions, useToast } from "@chakra-ui/react";
import * as React from "react";
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCheckCircle,
  FiInfo,
} from "react-icons/fi";
import { Notification } from "../components/Notification";
import { ApplicationContext } from "../api/context";
import {
  TypedApiErrorType,
  getApiErrorMessage,
  getTypedApiErrorMessage,
} from "../api/error";
import { GeneralApiErrorType } from "../api/base";

export enum NotificationType {
  Informational,
  Error,
  Success,
  Warning,
}

type ActionButton = {
  title: string;
  onClick: () => void;
  shouldClose?: boolean;
};

export interface Notification {
  title: string;
  description: string | React.ReactNode;
  type: NotificationType;
  hasClose: boolean;
  id?: string;
  visible?: boolean;
  primaryButton?: ActionButton;
  secondaryButton?: ActionButton;
}

type ToastOptions = {
  autoclose?: boolean;
  reference?: {
    id: string;
    mode: "update" | "deduplicate";
  };
};

export function showNotification(
  notification: Notification,
  toast: ReturnType<typeof useToast>,
  options?: ToastOptions,
) {
  const toastPayload: UseToastOptions = {
    position: "top-right",
    duration: options?.autoclose ?? true ? 7000 : null,
    render: (props) => (
      <Notification
        content={notification.description}
        hasClose={notification.hasClose}
        icon={buildIcon(notification.type)}
        id={props.id}
        onClose={props.onClose}
        title={notification.title}
        primaryButton={notification.primaryButton}
        secondaryButton={notification.secondaryButton}
      />
    ),
  };
  if (
    options?.reference !== undefined &&
    toast.isActive(options.reference.id)
  ) {
    if (options.reference.mode === "update") {
      toast.update(options.reference.id, toastPayload);
    }
  } else {
    toast({ ...toastPayload, id: options?.reference?.id });
  }
}

export function showErrorNotification(
  toast: ReturnType<typeof useToast>,
  title: string,
  error: GeneralApiErrorType,
  options?: ToastOptions,
) {
  const description = getApiErrorMessage(error);
  return showNotification(
    {
      title,
      description,
      type: NotificationType.Error,
      hasClose: true,
    },
    toast,
    options,
  );
}

export function showTypedErrorNotification(
  toast: ReturnType<typeof useToast>,
  applicationContext: ApplicationContext,
  title: string,
  error: TypedApiErrorType,
  options?: ToastOptions,
) {
  const description = getTypedApiErrorMessage(applicationContext, error);
  return showNotification(
    {
      title,
      description,
      type: NotificationType.Error,
      hasClose: true,
    },
    toast,
    options,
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
