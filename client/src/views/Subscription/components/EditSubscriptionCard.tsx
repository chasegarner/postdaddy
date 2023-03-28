import {
  BoxProps,
  Button,
  HStack,
  Skeleton,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  cancelSubscription,
  getNextPayment,
  GetNextPaymentResponse,
  undoCancelSubscription,
} from "../../../api/subscriptions";
import { useActionModal } from "../../../components/ActionDialog";
import { Card } from "../../../components/Card";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../../context/NotificationContext";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { Paths } from "../../../routes";
import { formatBillingDate } from "../../../utilities/date";
import { formatCurrency } from "../../../utils";
import { getPlanTypeString, getPricingTierString } from "./common";

interface Props extends BoxProps {}

export function EditSubscriptionCard(props: Props) {
  const { showModal } = useActionModal();
  const navigate = useNavigate();
  const toast = useToast();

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
        <Text fontSize="lg" fontWeight={"semibold"}>
          No Active Subscription
        </Text>
      </Card>
    );
  }

  const subscriptionIsEnding = subscription.renewal === null;

  const periodDowngrade =
    subscription.current.period === "annual" &&
    subscription.renewal?.period === "monthly";
  const planDowngrade =
    subscription.current.plan === "premium" &&
    subscription.renewal?.plan === "personal";
  const pricingTierChange =
    !subscriptionIsEnding &&
    subscription.current.pricing_tier !== subscription.renewal?.pricing_tier;

  const nextSubDate = formatBillingDate(
    subscription.current.billing_date,
    timezone,
    use24HourTime
  );

  return (
    <Card {...props}>
      <Stack>
        <HStack justify={"space-between"} align="flex-start">
          <Stack>
            <Text fontSize="lg" fontWeight={"semibold"}>
              {getPlanTypeString(subscription.current.plan)} Plan
            </Text>
            <Text fontWeight={"medium"}>
              Pricing: {getPricingTierString(subscription.current.pricing_tier)}
            </Text>
          </Stack>
          {!subscriptionIsEnding && (
            <Button
              colorScheme={"blue"}
              onClick={() => navigate(Paths.ChangeSubscription)}
            >
              Update Subscription
            </Button>
          )}
          {subscriptionIsEnding && (
            <Button
              colorScheme={"green"}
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
                      await reloadUserInfo(contextDispatch);
                      generateNotification(
                        {
                          title: "Subscription resumed",
                          description: `Your subscription has been resumed and will bill on ${nextSubDate}.`,
                          type: NotificationType.Success,
                          hasClose: true,
                        },
                        toast
                      );
                      close();
                    } else {
                      showApiError(
                        toast,
                        "Unable to resume subscription",
                        response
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
          )}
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
          {periodDowngrade && (
            <Text>
              At the end of the billing period, your billing period will switch
              from annual to monthly.
            </Text>
          )}
          {planDowngrade && (
            <Text>
              At the end of the billing period, your plan will switch from{" "}
              {getPlanTypeString(subscription.current.plan)} to{" "}
              {getPlanTypeString(subscription.renewal?.plan ?? "unknown")}.
            </Text>
          )}
          {subscriptionIsEnding && (
            <Text color={"red.500"} fontWeight={"medium"}>
              Your subscription will not renew after the end date. You'll lose
              access to paid PostDaddy features at this time.
            </Text>
          )}
          {subscriptionIsEnding &&
            subscription.current.pricing_tier !== undefined && (
              <Text color={"red.500"} fontWeight={"medium"}>
                If you resubscribe later, you'll lose your current pricing terms
                ({getPricingTierString(subscription.current.pricing_tier)}).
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
                  nextPayment.next.currency
                )}
                .
              </Text>
            )}
          {!subscriptionIsEnding && nextPayment === "error" && (
            <Text color={"red.500"}>
              Could not load next payment amount. Please try again later.
              Contact support if the error persists or if billing is urgent.
            </Text>
          )}
          {!subscriptionIsEnding && nextPayment === undefined && (
            <Skeleton>
              <Text>...</Text>
            </Skeleton>
          )}
        </Stack>
      </Stack>
    </Card>
  );
}
