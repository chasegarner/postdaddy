import {
  Box,
  Button,
  HStack,
  Icon,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaChevronRight } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import {
  cancelSubscription,
  initiatePaymentMethodChange,
  undoCancelSubscription,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import { Card } from "../../components/Card";
import { useStripeContext } from "../../context/StripeContext";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { Paths } from "../../routes";
import { PriceDisplay } from "./PriceDisplay";

export function ManageSubscriptionsView() {
  const [paymentChangeLoading, setPaymentChangeLoading] = React.useState(false);

  const { showModal } = useActionModal();
  const navigate = useNavigate();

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
    <Stack>
      <Stack
        justify={"space-between"}
        flexDir={{ base: "column", lg: "row" }}
        spacing={6}
      >
        <Card>
          <Text>Subscription</Text>
          <PriceDisplay
            monthly={subscriptionInfo.period === "monthly"}
            currency={subscriptionInfo.currentPrice?.currency}
            price={subscriptionInfo.currentPrice?.value}
          />
          <HStack>
            <Button onClick={() => navigate(Paths.ChangeSubscription)}>
              Change Subscription
            </Button>
            <Text>Your Plan: {subscriptionInfo.planType}</Text>
            {!subscriptionInfo.subscriptionCanceled && (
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
                      await cancelSubscription();
                      await reloadUserInfo(userInfo.dispatch);
                      setLoading(false);
                      close();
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
            {subscriptionInfo.subscriptionCanceled && (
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
                      await reloadUserInfo(userInfo.dispatch);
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
        </Card>
        <Card>
          <Text>Payment Method</Text>
          <Button
            loadingText="Redirecting to Stripe..."
            isLoading={paymentChangeLoading}
            onClick={async () => {
              setPaymentChangeLoading(true);
              const [success, response] = await initiatePaymentMethodChange();
              if (!success || !stripeContext.state.stripe) {
                alert("Could not load checkout session");
                return;
              }
              const { error } =
                await stripeContext.state.stripe.redirectToCheckout({
                  sessionId: response.session_id,
                });

              if (error) {
                alert(error.message);
              }
              setPaymentChangeLoading(false);
            }}
          >
            Update Payment Method
          </Button>
        </Card>
      </Stack>
      <Card>
        <Text>Invoices</Text>
      </Card>
    </Stack>
  );
}

interface OptionCardProps {
  title: string;
  description: string;
  onClick?: () => void;
}
