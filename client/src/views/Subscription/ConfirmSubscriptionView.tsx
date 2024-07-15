import { useInterval, useToast } from "@chakra-ui/react";
import React from "react";
import { confirmSubscription } from "../../api/subscriptions";
import {
  useApplicationData,
  useReloadApplicationState,
} from "../../context/ApplicationStateContext";
import { Navigate } from "react-router-dom";
import { Paths } from "../../routes";
import { LoadingView } from "../LoadingView";
import {
  NotificationType,
  showNotification,
} from "../../context/NotificationContext";

type SubscriptionState = "waiting" | "confirmed" | "not-confirmed" | "error";

export function ConfirmSubscriptionView() {
  const { subscription } = useApplicationData();
  const reloadApplicationState = useReloadApplicationState();
  const toast = useToast();

  const [attempts, setAttempts] = React.useState(5);
  const [subscriptionState, setSubscriptionState] =
    React.useState<SubscriptionState>(
      subscription.current === null ? "waiting" : "confirmed",
    );

  useInterval(
    async () => {
      const [success, response] = await confirmSubscription();
      if (success) {
        if (response.confirmed) {
          await reloadApplicationState({ reloadPage: true });
          setSubscriptionState("confirmed");
        } else if (attempts <= 0) {
          setSubscriptionState("not-confirmed");
        } else {
          setAttempts(attempts - 1);
        }
      } else {
        setSubscriptionState("error");
      }
    },
    subscriptionState === "waiting" ? 2000 : null,
  );

  if (subscriptionState === "confirmed") {
    return <Navigate to={`${Paths.ScheduledPosts}?subscription=initial`} />;
  }

  if (subscriptionState === "not-confirmed") {
    return <Navigate to={Paths.ScheduledPosts} />;
  }

  if (subscriptionState === "error") {
    showNotification(
      {
        title: "Failed to confirm subscription",
        description: "",
        type: NotificationType.Error,
        hasClose: true,
      },
      toast,
    );
    return <Navigate to={Paths.ScheduledPosts} />;
  }

  return <LoadingView />;
}
