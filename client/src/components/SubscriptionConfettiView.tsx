import { useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";
import Confetti from "react-confetti";
import { useApplicationContext } from "../context/UserInfoContext";

export function SubscriptionConfettiView() {
  const { subscription } = useApplicationContext();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [confettiActive, setConfettiActive] = React.useState(false);

  React.useEffect(() => {
    const subscriptionStatus = searchParams.get("subscription");
    const confirmationMessage =
      upgradeMessages[subscriptionStatus as SubscriptionStatus] ?? null;

    if (subscriptionStatus && subscription.current !== null) {
      setConfettiActive(true);
      generateNotification(
        {
          title: "Subscription Confirmed",
          description: confirmationMessage,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    }

    if (subscriptionStatus !== null) {
      searchParams.delete("subscription");
      setSearchParams(searchParams);
    }
  }, [searchParams.get("subscription")]);

  return confettiActive ? (
    <Confetti numberOfPieces={500} recycle={false} />
  ) : null;
}

type SubscriptionStatus = "initial" | "upgrade";

const upgradeMessages: Record<SubscriptionStatus, string> = {
  initial:
    "Thanks for subscribing to PostDaddy! Your new plan is active immediately!",
  upgrade: "Thanks for upgrading! Your new plan is active immediately!",
} as const;
