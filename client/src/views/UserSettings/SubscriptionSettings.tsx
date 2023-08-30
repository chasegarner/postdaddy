import { Stack, StackProps, useToast } from "@chakra-ui/react";
import * as React from "react";
import { UsageCard } from "../../components/UsageCard";
import { useApplicationContext } from "../../context/UserInfoContext";
import { ManageSubscriptionsView } from "../Subscription/ManageSubscriptionsView";
import { PickSubscriptionView } from "../Subscription/PickSubscriptionView";
import { HeadingGroup } from "./HeadingGroup";
import { CompOfferView } from "../Subscription/CompOfferView";
import { useSearchParams } from "react-router-dom";
import {
  NotificationType,
  generateNotification,
} from "../../context/NotificationContext";

export function SubscriptionSettings(props: StackProps) {
  const appContext = useApplicationContext();
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  React.useEffect(() => {
    if (params.get("payment_updated") === "true") {
      generateNotification(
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

  if (
    appContext.subscription.current === null &&
    appContext.subscription.comp
  ) {
    return <CompOfferView />;
  }

  if (appContext.subscription.current === null) {
    return <PickSubscriptionView />;
  }
  return (
    <Stack spacing={10}>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description="Manage your subscription to PostDaddy."
          size="xs"
          title="Active Subscription"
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
