import {
  BoxProps,
  Button,
  HStack,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  cancelSubscription,
  undoCancelSubscription,
} from "../../../api/subscriptions";
import { useActionModal } from "../../../components/ActionDialog";
import { Card } from "../../../components/Card";
import { showApiError } from "../../../context/NotificationContext";
import { reloadUserInfo, useUserInfo } from "../../../context/UserInfoContext";
import { Paths } from "../../../routes";
import { PriceDisplay } from "../PriceDisplay";

interface Props extends BoxProps {}

export function EditSubscriptionCard(props: Props) {
  const { showModal } = useActionModal();
  const navigate = useNavigate();
  const toast = useToast();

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

  return (
    <Card {...props}>
      <Stack>
        <Text fontSize="lg" fontWeight={"semibold"}>
          Current Plan
        </Text>
        <HStack justify={"space-between"}>
          <Stack>
            <Text>
              Your Plan:{" "}
              {planTypeStrings[subscriptionInfo.planType ?? ""] ?? "Unknown"}
            </Text>
            {subscriptionInfo.pricingTier && (
              <Text>
                Pricing Terms:{" "}
                {pricingTermsStrings[subscriptionInfo.pricingTier] ?? "Special"}
              </Text>
            )}
          </Stack>
          <PriceDisplay
            monthly={subscriptionInfo.period === "monthly"}
            currency={subscriptionInfo.currentPrice?.currency}
            price={subscriptionInfo.currentPrice?.value}
          />
        </HStack>
        <HStack>
          <Button onClick={() => navigate(Paths.ChangeSubscription)}>
            Change Subscription
          </Button>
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
                    const [success, response] = await cancelSubscription();
                    if (!success) {
                      showApiError(
                        toast,
                        "Could not cancel subscription, please reach out to support",
                        response
                      );
                    } else {
                      await reloadUserInfo(userInfo.dispatch);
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
      </Stack>
    </Card>
  );
}

const planTypeStrings: Record<string, string> = {
  personal: "Personal",
  premium: "Premium",
};

const pricingTermsStrings: Record<string, string> = {
  introductory: "Introductory Forever",
};
