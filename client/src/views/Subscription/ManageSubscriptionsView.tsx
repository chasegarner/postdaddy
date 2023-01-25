import {
  Box,
  Button,
  Icon,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaChevronRight } from "react-icons/fa";
import {
  cancelSubscription,
  initiatePaymentMethodChange,
  undoCancelSubscription,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import { Card } from "../../components/Card";
import { useStripeContext } from "../../context/StripeContext";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { PriceDisplay } from "./PriceDisplay";

export function ManageSubscriptionsView() {
  const { showModal } = useActionModal();

  const userInfo = useUserInfo();
  const subscriptionInfo = userInfo.state.currentPlan;

  const nextSubDate = DateTime.fromISO(subscriptionInfo.nextRenewDate!)
    .setLocale(navigator.language)
    .setZone(userInfo.state.userInfo.settings?.timezone ?? undefined)
    .toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !userInfo.state.userInfo.settings?.use_24_hour_time,
    });

  const stripeContext = useStripeContext();

  return (
    <Stack spacing={3}>
      <Card>
        <Text>Subscription</Text>
        <PriceDisplay
          monthly={subscriptionInfo.period === "monthly"}
          currency={subscriptionInfo.currentPrice?.currency}
          price={subscriptionInfo.currentPrice?.value}
        />
      </Card>
      {/* <Text>
        You're currently subscribed to the {subscriptionInfo.planType} plan for{" "}
        {subscriptionInfo.currentPrice}/{subscriptionInfo.period}.{" "}
        {subscriptionInfo.subscriptionCanceled
          ? `Your subscription will end on ${nextSubDate} if your subscription is not resumed.`
          : `The next
        renewal date is ${nextSubDate}.`}
      </Text>
      <OptionCard
        title="Change Subscription"
        description="Upgrade or downgrade your personal PostDaddy subscription."
      />
      <OptionCard
        title="Update Payment Method"
        description="Change the payment method on your subscription."
        onClick={async () => {
          const [success, response] = await initiatePaymentMethodChange();
          if (!success || !stripeContext.state.stripe) {
            alert("Could not load checkout session");
            return;
          }
          const { error } = await stripeContext.state.stripe.redirectToCheckout(
            {
              sessionId: response.session_id,
            }
          );

          if (error) {
            alert(error.message);
          }
        }}
      /> */}
      {!subscriptionInfo.subscriptionCanceled && (
        <OptionCard
          title="Cancel Subscription"
          description="Cancel your current PostDaddy subscription."
          onClick={() =>
            showModal({
              title: "Cancel Subscription?",
              children: (
                <Text>You will lose access to features on {nextSubDate}.</Text>
              ),
              action: async (close, setLoading) => {
                setLoading(true);
                await cancelSubscription();
                await reloadUserInfo(userInfo.dispatch);
                setLoading(false);
                close();
              },
              actionButtonText: "Cancel Subscription",
            })
          }
        />
      )}
      {subscriptionInfo.subscriptionCanceled && (
        <OptionCard
          title="Undo Cancel Subscription"
          description="Change your mind about canceling? Resume your current PostDaddy subscription."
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
                await reloadUserInfo(userInfo.dispatch);
                setLoading(false);
                close();
              },
              actionButtonText: "Cancel Subscription",
            })
          }
        />
      )}
      {/* <OptionCard title="Create Business Subscription" description="Create a new business subscription to create a team."/> */}
    </Stack>
  );
}

interface OptionCardProps {
  title: string;
  description: string;
  onClick?: () => void;
}

export function OptionCard(props: OptionCardProps) {
  return (
    <Stack
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius="xl"
      bgColor={"bg-surface"}
      py="6"
      cursor="pointer"
      direction="row"
      px="6"
      onClick={props.onClick}
    >
      <Box flex="1">
        <Text color="emphasized" fontWeight="medium" fontSize="md">
          {props.title}
        </Text>
        <Text color="muted" fontSize="sm">
          {props.description}
        </Text>
      </Box>
      <Icon as={FaChevronRight}></Icon>
    </Stack>
  );
}
