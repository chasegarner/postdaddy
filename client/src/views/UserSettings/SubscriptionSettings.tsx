import { Stack, StackProps, useToast } from "@chakra-ui/react";
import * as React from "react";
import { UsageCard } from "@/components/UsageCard";
import { useApplicationData } from "@/context/ApplicationStateContext";
import { ManageSubscriptionsView } from "@/views/Subscription/ManageSubscriptionsView";
import { PickSubscriptionView } from "@/views/Subscription/PickSubscriptionView";
import { HeadingGroup } from "./HeadingGroup";
import { CompOfferSubscriptionView } from "@/views/Subscription/CompOfferSubscriptionView";
import { useSearchParams } from "react-router-dom";
import {
  NotificationType,
  showNotification,
} from "@/context/NotificationContext";

export function SubscriptionSettings(props: StackProps) {
  const appData = useApplicationData();
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  React.useEffect(() => {
    if (params.get("payment_updated") === "true") {
      showNotification(
        {
          title: "Payment Method Updated",
          description: "Payment method successfully updated.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      params.delete("payment_updated");
      setParams(params);
    }
  }, []);

  if (appData.subscription.current === null && appData.subscription.comp) {
    return <CompOfferSubscriptionView />;
  }

  if (appData.subscription.current === null) {
    return <PickSubscriptionView />;
  }
  return (
    <Stack spacing={10}>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description="Manage your subscription to PostDaddy."
          size="xs"
          title="My Subscription"
        />
        <ManageSubscriptionsView />
      </Stack>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description="Check your usage for the current period and your subscription."
          size="xs"
          title="Limits"
        />
        <UsageCard />
      </Stack>
    </Stack>
  );
}
