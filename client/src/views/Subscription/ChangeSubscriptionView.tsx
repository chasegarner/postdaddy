import {
  Button,
  Container,
  Heading,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { FaRegTimesCircle } from "react-icons/fa";
import { getSubscriptionUpdatePrices } from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import {
  useApplicationData,
  useDatePreferences,
} from "../../context/ApplicationStateContext";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { Paths } from "../../routes";
import { SubscriptionSelectGrid } from "./components/SubscriptionSelectGrid";
import { ConfirmSubscriptionChangeModal } from "./components/ConfirmSubscriptionChangeModal";
import { formatBillingDate } from "../../utilities/date";
import { useIsDesktop } from "../../hooks/desktop";
import { CancelSubscriptionModal } from "./components/CancelSubscriptionModal";
import { useQuery } from "@tanstack/react-query";
import { Card } from "../../components/Card";

export function ChangeSubscriptionView() {
  const { subscription } = useApplicationData();
  const navigate = useNavigate();
  const { pushModal } = useActionModal();

  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  const { status, data: prices } = useQuery({
    queryKey: ["subscription", "prices", "update"],
    staleTime: 1000 * 60 * 60, // 1 hour
    queryFn: async (_info) => {
      const [success, data] = await getSubscriptionUpdatePrices();

      if (!success) {
        throw new Error("Failed to load subscription prices");
      }

      return data.subscriptions;
    },
  });

  if (subscription.current === null) {
    return <Navigate to={Paths.Subscription} />;
  }

  const nextSubDate = formatBillingDate(
    subscription.current.billing_date,
    timezone,
    use24HourTime,
  );

  function returnToSubscriptionSettings() {
    navigate(Paths.Subscription);
  }

  if (status === "loading") {
    return (
      <Stack height="50vh" align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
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
            pushModal(CancelSubscriptionModal, {
              endDate: nextSubDate,
              returnToSubscriptionSettings,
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
        {status === "success" && (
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
            selectAction={async (plan, monthly) => {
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
        )}
        {status === "error" && (
          <Container py="12" maxW="7xl">
            <Card>
              <Text fontWeight={"medium"} color={"red"}>
                Failed to load subscription price data. Please try again later.
              </Text>
            </Card>
          </Container>
        )}
      </Stack>
    </ProcessLayout>
  );
}
