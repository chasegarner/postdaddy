import { Text, useToast } from "@chakra-ui/react";
import React from "react";
import { Navigate, redirect, useNavigate } from "react-router-dom";
import { changeSubscription } from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { Paths } from "../../routes";
import { SubscriptionSelectView } from "./SubscriptionSelectView";

export function ChangeSubscriptionView() {
  const userInfo = useUserInfo();
  const toast = useToast();
  const navigate = useNavigate();
  const { showModal } = useActionModal();

  if (userInfo.state.currentPlan.planType === "none") {
    return <Navigate to={Paths.Subscription} />;
  }

  return (
    <SubscriptionSelectView
      selectAction={(tier, monthly) => {
        showModal({
          title: "Change Subscription",
          children: (
            <Text>Are you sure you want to change your subscription?</Text>
          ),
          actionButtonText: "Update Subscription",
          action: async (close, setLoading) => {
            setLoading(true);

            const [success, response] = await changeSubscription(
              tier as any,
              monthly ? "monthly" : "annual"
            );

            if (success) {
              await sleep(2000);
              await reloadUserInfo(userInfo.dispatch);
              generateNotification(
                {
                  title: "Subscription Updated",
                  description: "Your subscription has been updated.",
                  type: NotificationType.Success,
                  hasClose: true,
                },
                toast
              );
              navigate(Paths.Subscription);
              close();
            } else {
              showApiError(toast, "Failed to update subscription", response);
            }

            setLoading(false);
          },
        });
      }}
    />
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
