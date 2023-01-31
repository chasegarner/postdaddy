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
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { Paths } from "../../../routes";
import { PriceDisplay } from "../PriceDisplay";

interface Props extends BoxProps {}

export function EditSubscriptionCard(props: Props) {
  const { showModal } = useActionModal();
  const navigate = useNavigate();
  const toast = useToast();

  const { timezone, use24HourTime } = useDatePreferences();
  const { subscription } = useApplicationContext();
  const contextDispatch = useContextDispatch();

  const nextSubDate = DateTime.fromISO(subscription.next_renew_date)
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
              {planTypeStrings[subscription.plan_type ?? ""] ?? "Unknown"}
            </Text>
            {subscription.pricing_tier && (
              <Text>
                Pricing Terms:{" "}
                {pricingTermsStrings[subscription.pricing_tier] ?? "Special"}
              </Text>
            )}
          </Stack>
          <PriceDisplay
            monthly={subscription.period === "monthly"}
            currency={subscription.current_price?.currency}
            price={subscription.current_price?.value}
          />
        </HStack>
        <HStack>
          <Button onClick={() => navigate(Paths.ChangeSubscription)}>
            Change Subscription
          </Button>
          {!subscription.canceled && (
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
          {subscription.canceled && (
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
