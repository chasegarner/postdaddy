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
import { ConfirmSubscriptionChangeModal } from "./components/ConfirmSubscriptionChangeModal";
import { formatBillingDate } from "../../utilities/date";
import { useIsDesktop } from "../../hooks/desktop";

export function ChangeSubscriptionView() {
  const { subscription } = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const toast = useToast();
  const [prices, setPrices] = React.useState<SubscriptionPrices | undefined>();
  const navigate = useNavigate();
  const { pushModal, showModal } = useActionModal();

  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  React.useEffect(() => {
    if (subscription.current !== null) {
      loadSubscriptionPrices();
    }
  }, []);

  if (subscription.current === null) {
    return <Navigate to={Paths.Subscription} />;
  }

  const nextSubDate = formatBillingDate(
    subscription.current.billing_date,
    timezone,
    use24HourTime,
  );

  async function loadSubscriptionPrices() {
    const [success, data] = await getSubscriptionUpdatePrices();
    if (success) {
      setPrices(data.subscriptions);
    } else {
      setPrices(undefined);
      showApiError(toast, "Failed to load subscription prices", data);
    }
  }

  function returnToSubscriptionSettings() {
    navigate(Paths.Subscription);
  }

  return (
    <ProcessLayout
      backButtonAction={returnToSubscriptionSettings}
      backButtonText={isDesktop ? "Return to Settings" : "Back"}
      rightButton={
        <Button
          colorScheme="red"
          leftIcon={<FaRegTimesCircle />}
          onClick={() =>
            showModal({
              title: "Cancel Subscription?",
              children: (
                <Text>
                  You will lose access to paid features on {nextSubDate}.
                </Text>
              ),
              action: async (close, setLoading) => {
                setLoading(true);
                const [success, response] = await cancelSubscription();
                if (success) {
                  await reloadUserInfo(contextDispatch);
                  generateNotification(
                    {
                      title: "Subscription canceled",
                      description: `Your subscription will end on ${nextSubDate}. Thanks for using PostDaddy!`,
                      type: NotificationType.Success,
                      hasClose: true,
                    },
                    toast,
                  );
                  close();
                  returnToSubscriptionSettings();
                } else {
                  showApiError(
                    toast,
                    "Could not cancel subscription, please reach out to support",
                    response,
                  );
                }
                setLoading(false);
              },
              actionButtonText: "Cancel Subscription",
              actionButtonProps: {
                colorScheme: "red",
              },
              cancelButtonText: "Keep Subscription",
            })
          }
          size={isDesktop ? "md" : "sm"}
          variant="ghost"
        >
          Cancel Subscription
        </Button>
      }
    >
      <Stack>
        <Heading size={isDesktop ? "lg" : "sm"} textAlign="center">
          Change Subscription
        </Heading>
        {/* TODO: If the user's current plan is no longer purchasable, let them know with the caveat flag */}
        <SubscriptionSelectGrid
          current={{
            plan: subscription.current.plan.value,
            monthly: subscription.current.period.value === "monthly",
          }}
          initialMonthly={subscription.renewal?.period.value === "monthly"}
          makeButtonText={(plan, monthly) => {
            const selectedPlan = plan === subscription.renewal?.plan.value;
            const selectedPeriod =
              monthly === (subscription.renewal?.period.value === "monthly");
            const currentPlan = plan === subscription.current?.plan.value;
            const currentPeriod =
              monthly === (subscription.current?.period.value === "monthly");
            if (
              currentPlan &&
              currentPeriod &&
              currentPlan === selectedPeriod &&
              currentPeriod === selectedPeriod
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
          selected={
            subscription.renewal
              ? {
                  plan: subscription.renewal.plan.value,
                  monthly: subscription.renewal.period.value === "monthly",
                }
              : undefined
          }
        />
      </Stack>
    </ProcessLayout>
  );
}
