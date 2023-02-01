import { Button, Heading, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { FaRegTimesCircle } from "react-icons/fa";
import {
  cancelSubscription,
  changeSubscription,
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
import { SubscriptionSelectGrid } from "./SubscriptionSelectGrid";
import { DateTime } from "luxon";

export function ChangeSubscriptionView() {
  const { subscription } = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const toast = useToast();
  const [prices, setPrices] = React.useState<SubscriptionPrices | undefined>();
  const navigate = useNavigate();
  const { showModal } = useActionModal();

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
          selected={{
            plan: subscription.current.plan,
            monthly: subscription.current.period === "monthly",
          }}
          makeButtonText={(plan, monthly) => {
            const samePlan = plan === subscription.current.plan;
            const samePeriod =
              monthly === (subscription.current.period === "monthly");
            if (samePlan && samePeriod) {
              return "Subscribed";
            } else if (samePlan) {
              return "Change Billing Period";
            } else if (!samePeriod) {
              return "Change Plan and Billing Period";
            }
            return "Change Plan";
          }}
          prices={prices}
          selectAction={(plan, monthly) => {
            showModal({
              title: "Change Subscription",
              children: (
                <Text>Are you sure you want to change your subscription?</Text>
              ),
              actionButtonText: "Update Subscription",
              action: async (close, setLoading) => {
                setLoading(true);

                const [success, response] = await changeSubscription(
                  plan as any,
                  monthly ? "monthly" : "annual"
                );

                if (success) {
                  await sleep(2000);
                  await reloadUserInfo(contextDispatch);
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
                  showApiError(
                    toast,
                    "Failed to update subscription",
                    response
                  );
                }

                setLoading(false);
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
