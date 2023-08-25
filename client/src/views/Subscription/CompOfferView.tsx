import { Heading, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../hooks/desktop";
import { PricingCard } from "./components/PricingCard";
import {
  generateFeaturesList,
  getUserFacingPlanDescription,
  getUserFacingPlanName,
} from "./components/common";
import { Price } from "../../api/context";
import {
  acceptComplimentarySubscription,
  declineComplimentarySubscription,
  getComplimentarySubscriptionDetails,
} from "../../api/subscriptions";
import { CompedSubscription } from "../../model/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { sleep } from "../../utils";

export function CompOfferView() {
  const isDesktop = useIsDesktop();
  const toast = useToast();
  const { showModal } = useActionModal();
  const userInfo = useUserInfo();

  const [offerDetails, setOfferDetails] = React.useState<
    CompedSubscription | "error" | undefined
  >();

  async function getOfferDetails() {
    const [success, response] = await getComplimentarySubscriptionDetails();

    if (success) {
      setOfferDetails(response.subscription);
    } else {
      setOfferDetails("error");
    }
  }

  React.useEffect(() => {
    getOfferDetails();
  }, []);

  if (offerDetails === undefined) {
    return (
      <Stack align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
  }

  if (offerDetails === "error") {
    return (
      <Text color="red">
        Error loading offer details. Please try again later.
      </Text>
    );
  }

  return (
    <Stack align="center" spacing={10}>
      <Heading
        as="h1"
        fontWeight="bold"
        size={isDesktop ? "md" : "sm"}
        textAlign="center"
      >
        You&apos;ve got a free subscription offer!
      </Heading>
      <PricingCard
        buttonText="Accept Subscription"
        cancelButtonAction={() =>
          showModal({
            title: "Decline Subscription?",
            children:
              "Are your sure you want to decline your free subscription? If you decline, your offer will no longer be available.",
            actionButtonText: "Decline Subscription",
            cancelButtonText: "Go Back",
            actionButtonProps: { colorScheme: "red" },
            action: async (close, setLoading) => {
              setLoading(true);

              const [success, response] =
                await declineComplimentarySubscription();

              if (success) {
                const [success, response] = await reloadUserInfo(
                  userInfo.dispatch,
                  true,
                );
                generateNotification(
                  {
                    title: "Subscription offer declined",
                    description: "Your subscription offer was declined.",
                    type: NotificationType.Success,
                    hasClose: true,
                  },
                  toast,
                );
                // TODO: Reload page
                close();
              } else {
                showApiError(toast, "Failed to decline subscription", response);
              }

              setLoading(false);
            },
          })
        }
        cancelButtonText="Decline Subscription"
        current={false}
        description={getUserFacingPlanDescription(offerDetails.plan)}
        disabled={false}
        features={generateFeaturesList(offerDetails.features)}
        key={offerDetails.plan}
        monthly={offerDetails.period === "monthly"}
        name={getUserFacingPlanName(offerDetails.plan)}
        plan={offerDetails.plan}
        price={{ amount: 1000, currency: "usd" }}
        salePrice="Free"
        selectAction={() =>
          showModal({
            title: "Accept Subscription?",
            children: (
              <Stack>
                <Text>You will receive a free subscription to PostDaddy!</Text>
                <Text>
                  Note that this subscription may be terminated by the service
                  at any time. You will be notified of any changes at least one
                  month beforehand.
                </Text>
              </Stack>
            ),
            action: async (close, setLoading) => {
              setLoading(true);
              const [success, response] =
                await acceptComplimentarySubscription();
              if (success) {
                await sleep(5_000);
                const [success, response] = await reloadUserInfo(
                  userInfo.dispatch,
                  true,
                );
                generateNotification(
                  {
                    title: "Subscription offer accepted",
                    description:
                      "Your subscription offer was accepted. Welcome to PostDaddy!",
                    type: NotificationType.Success,
                    hasClose: true,
                  },
                  toast,
                );
                // TODO: Reload page
                close();
              } else {
                showApiError(toast, "Failed to accept subscription", response);
              }
              setLoading(false);
            },
            actionButtonText: "Accept Subscription",
            actionButtonProps: {
              colorScheme: "green",
            },
          })
        }
      />
    </Stack>
  );
}
