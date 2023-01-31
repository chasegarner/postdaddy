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
import { showApiError } from "../../../context/NotificationContext";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { Paths } from "../../../routes";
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
  }, []);

  async function getNextPaymentAmount() {
    const [success, response] = await getNextPayment();
    if (success) {
      setNextPayment(response);
    } else {
      setNextPayment("error");
    }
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

  const nextSubDate = DateTime.fromISO(subscription.current.end_date)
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
                    await undoCancelSubscription();
                    await reloadUserInfo(contextDispatch);
                    setLoading(false);
                    close();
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
            <Text>Your billing period will switch from annual to monthly.</Text>
          )}
          {planDowngrade && (
            <Text>
              Your plan will switch from{" "}
              {getPlanTypeString(subscription.current.plan)} to{" "}
              {subscription.renewal?.plan}.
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
                If you resubscribe later, you'll lose access to your current
                pricing terms (
                {getPricingTierString(subscription.current.pricing_tier)}).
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
                  2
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
        {/* <HStack>
          <Button onClick={() => navigate(Paths.ChangeSubscription)}>
            Change Subscription
          </Button>
          {subscription.renewal !== null && (
            <Button
              colorScheme={"red"}
              onClick={() =>
                showModal({
                  title: "Cancel Subscription?",
                  children: (
                    <Text>
                      You will lose access to features on {nextSubDate}.
                    </Text>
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
                      close();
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
          )}
          {subscription.renewal === null && (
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
                    await undoCancelSubscription();
                    await reloadUserInfo(contextDispatch);
                    setLoading(false);
                    close();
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
        </HStack> */}
      </Stack>
    </Card>
  );
}
