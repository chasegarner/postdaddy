import {
  BoxProps,
  Button,
  HStack,
  Skeleton,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  getNextPayment,
  GetNextPaymentResponse,
  undoCancelSubscription,
} from "../../../api/subscriptions";
import { useActionModal } from "../../../components/ActionDialog";
import { Card } from "../../../components/Card";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
} from "../../../context/NotificationContext";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { Paths } from "../../../routes";
import { formatBillingDate } from "../../../utilities/date";
import { getUserFacingPlanName, getPricingTierString } from "./common";
import { useIsDesktop } from "../../../hooks/desktop";
import { formatCurrency } from "../../../utilities/string";
import { sleep } from "../../../utilities/async";

interface Props extends BoxProps {}

export function EditSubscriptionCard(props: Props) {
  const { showModal } = useActionModal();
  const navigate = useNavigate();
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const { timezone, use24HourTime } = useDatePreferences();
  const { subscription } = useApplicationContext();
  const contextDispatch = useContextDispatch();

  const [nextPayment, setNextPayment] = React.useState<
    GetNextPaymentResponse | "error" | undefined
  >(undefined);

  React.useEffect(() => {
    getNextPaymentAmount();
  }, [subscription]);

  async function getNextPaymentAmount() {
    const [success, response] = await getNextPayment();
    if (success) {
      setNextPayment(response);
    } else {
      setNextPayment("error");
    }
  }

  if (subscription.current === null) {
    return (
      <Card>
        <Text fontSize="lg" fontWeight="semibold">
          No Active Subscription
        </Text>
      </Card>
    );
  }

  const subscriptionIsEnding = subscription.renewal === null;

  const pricingTierChange =
    !subscriptionIsEnding &&
    subscription.current.pricing_tier !== subscription.renewal?.pricing_tier;

  const nextSubDate = formatBillingDate(
    subscription.current.billing_date,
    timezone,
    use24HourTime,
  );

  const subscriptionChangeButton = subscriptionIsEnding ? (
    <Button
      colorScheme="green"
      onClick={() =>
        showModal({
          title: "Resume Subscription?",
          children: (
            <Text>
              If resumed, your subscription will be auto-renewed on{" "}
              {nextSubDate}.
            </Text>
          ),
          action: async (close, setLoading) => {
            setLoading(true);
            const [success, response] = await undoCancelSubscription();
            if (success) {
              await sleep(4000);
              await reloadUserInfo(contextDispatch);
              showNotification(
                {
                  title: "Subscription resumed",
                  description: `Your subscription has been resumed and will bill on ${nextSubDate}.`,
                  type: NotificationType.Success,
                  hasClose: true,
                },
                toast,
              );
              close();
            } else {
              showErrorNotification(
                toast,
                "Unable to resume subscription",
                response,
              );
            }
            setLoading(false);
          },
          actionButtonText: "Resume Subscription",
          actionButtonProps: {
            colorScheme: "green",
          },
        })
      }
    >
      Resume Subscription
    </Button>
  ) : (
    <Button
      colorScheme="blue"
      onClick={() => navigate(Paths.ChangeSubscription)}
    >
      Update Subscription
    </Button>
  );
  return (
    <Card {...props}>
      <Stack>
        <HStack align="flex-start" justify="space-between">
          <Stack>
            <Text fontSize="lg" fontWeight="semibold">
              {getUserFacingPlanName(subscription.current.plan.value)} Plan
            </Text>
            <Text fontWeight="medium">
              Pricing:{" "}
              {subscription.current.comp
                ? "Complimentary"
                : getPricingTierString(subscription.current.pricing_tier)}
            </Text>
          </Stack>
          {isDesktop && subscriptionChangeButton}
        </HStack>
        <Stack>
          <Text>The current billing period ends on {nextSubDate}.</Text>
          {pricingTierChange && (
            <Text>
              Your pricing tier is changing from{" "}
              {getPricingTierString(subscription.current.pricing_tier)} to{" "}
              {getPricingTierString(subscription.renewal?.pricing_tier)}.
            </Text>
          )}
          {subscription.renewal?.period.downgrade && (
            <Text>
              At the end of the billing period, your billing period will switch
              from annual to monthly.
            </Text>
          )}
          {subscription.renewal?.plan.downgrade && (
            <Text>
              At the end of the billing period, your plan will switch from{" "}
              {getUserFacingPlanName(subscription.current.plan.value)} to{" "}
              {getUserFacingPlanName(
                subscription.renewal?.plan.value ?? "unknown",
              )}
              .
            </Text>
          )}
          {subscriptionIsEnding && (
            <Text color="red.500" fontWeight="medium">
              Your subscription will not renew after the end date. You&apos;ll
              lose access to paid PostDaddy features at this time.
            </Text>
          )}
          {subscriptionIsEnding &&
            subscription.current.pricing_tier !== undefined && (
              <Text color="red.500" fontWeight="medium">
                If you resubscribe later, you&apos;ll lose your current pricing
                terms ({getPricingTierString(subscription.current.pricing_tier)}
                ).
              </Text>
            )}
          {!subscriptionIsEnding &&
            nextPayment &&
            nextPayment !== "error" &&
            nextPayment.next !== null && (
              <Text>
                Your subscription will renew the on the end date. Your payment
                method will be charged{" "}
                {formatCurrency(
                  nextPayment.next.amount / 100,
                  nextPayment.next.currency,
                )}
                .
              </Text>
            )}
          {!subscriptionIsEnding && nextPayment === "error" && (
            <Text color="red.500">
              Could not load next payment amount. Please try again later.
              Contact support if the error persists or if billing is urgent.
            </Text>
          )}
          {!subscriptionIsEnding && nextPayment === undefined && (
            <Skeleton>
              <Text>...</Text>
            </Skeleton>
          )}
          {!isDesktop && <Stack pt="3">{subscriptionChangeButton}</Stack>}
        </Stack>
      </Stack>
    </Card>
  );
}
