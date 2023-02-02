import { Button, Heading, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { FaRegTimesCircle } from "react-icons/fa";
import {
  cancelSubscription,
  getSubscriptionUpdatePrices,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { SubscriptionPrices } from "../../model/subscriptions";
import { Paths } from "../../routes";
import { SubscriptionSelectGrid } from "./components/SubscriptionSelectGrid";
import { DateTime } from "luxon";
import { ConfirmSubscriptionChangeModal } from "./components/ConfirmSubscriptionChangeModal";

export function ChangeSubscriptionView() {
  const { subscription } = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const toast = useToast();
  const [prices, setPrices] = React.useState<SubscriptionPrices | undefined>();
  const navigate = useNavigate();
  const { pushModal, showModal } = useActionModal();

  const { timezone, use24HourTime } = useDatePreferences();

  const nextSubDate = DateTime.fromISO(subscription.current.billing_date)
    .setLocale(navigator.language)
    .setZone(timezone)
    .toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
      timeZoneName: "shortGeneric",
    });

  if (
    subscription.current.plan === "none-personal" ||
    subscription.current.plan === "none-team"
  ) {
    return <Navigate to={Paths.Subscription} />;
  }

  async function loadSubscriptionPrices() {
    const [success, data] = await getSubscriptionUpdatePrices();
    if (success) {
      setPrices(data.subscriptions);
    } else {
      setPrices(undefined);
      showApiError(toast, "Failed to load subscription prices", data);
    }
  }

  React.useEffect(() => {
    loadSubscriptionPrices();
  }, []);

  function returnToSubscriptionSettings() {
    navigate(Paths.Subscription);
  }

  return (
    <ProcessLayout
      backButtonText="Return to Settings"
      backButtonAction={returnToSubscriptionSettings}
      rightButton={
        <Button
          colorScheme={"red"}
          variant="ghost"
          leftIcon={<FaRegTimesCircle />}
          onClick={() =>
            showModal({
              title: "Cancel Subscription?",
              children: (
                <Text>You will lose access to features on {nextSubDate}.</Text>
              ),
              action: async (close, setLoading) => {
                setLoading(true);
                const [success, response] = await cancelSubscription();
                if (!success) {
                  showApiError(
                    toast,
                    "Could not cancel subscription, please reach out to support",
                    response
                  );
                } else {
                  await reloadUserInfo(contextDispatch);
                  generateNotification(
                    {
                      title: "Subscription canceled",
                      description: `Your subscription will end on ${nextSubDate}. Thanks for using PostDaddy!`,
                      type: NotificationType.Success,
                      hasClose: true,
                    },
                    toast
                  );
                  close();
                  returnToSubscriptionSettings();
                }
                setLoading(false);
              },
              actionButtonText: "Cancel Subscription",
              actionButtonProps: {
                colorScheme: "red",
              },
            })
          }
        >
          Cancel Subscription
        </Button>
      }
    >
      <Stack>
        <Heading fontSize={"5xl"} textAlign={"center"}>
          Change Subscription
        </Heading>
        <SubscriptionSelectGrid
          initialMonthly={subscription.renewal?.period === "monthly"}
          selected={
            subscription.renewal
              ? {
                  plan: subscription.renewal.plan,
                  monthly: subscription.renewal.period === "monthly",
                }
              : undefined
          }
          current={{
            plan: subscription.current.plan,
            monthly: subscription.current.period === "monthly",
          }}
          makeButtonText={(plan, monthly) => {
            const selectedPlan = plan === subscription.renewal?.plan;
            const selectedPeriod =
              monthly === (subscription.renewal?.period === "monthly");
            const currentPlan = plan === subscription.current.plan;
            const currentPeriod =
              monthly === (subscription.current.period === "monthly");
            if (
              currentPlan &&
              currentPeriod &&
              currentPlan == selectedPeriod &&
              currentPeriod == selectedPeriod
            ) {
              return "Currently Subscribed";
            } else if (selectedPlan && selectedPeriod) {
              return "Selected for Renewal";
            } else if (currentPlan && currentPeriod) {
              return "Revert Subscription Changes";
            } else if (currentPlan) {
              return "Change Billing Period";
            } else if (!currentPeriod) {
              return "Change Plan and Billing Period";
            }
            return "Change Plan";
          }}
          prices={prices}
          selectAction={(plan, monthly) => {
            pushModal(ConfirmSubscriptionChangeModal, {
              newSubscription: {
                plan: plan as any,
                period: monthly ? "monthly" : "annual",
              },
            });
          }}
        />
      </Stack>
    </ProcessLayout>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
