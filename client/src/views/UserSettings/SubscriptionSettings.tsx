import { Stack, StackProps } from "@chakra-ui/react";
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { LimitsCard } from "../../components/UsageCard";
import { useApplicationContext } from "../../context/UserInfoContext";
import { ManageSubscriptionsView } from "../Subscription/ManageSubscriptionsView";
import { PickSubscriptionView } from "../Subscription/PickSubscriptionView";
import { HeadingGroup } from "./HeadingGroup";

export const SubscriptionSettings = (props: StackProps) => {
  const appContext = useApplicationContext();
  const navigate = useNavigate();

  if (appContext.subscription.current === null) {
    return <PickSubscriptionView />;
  }
  return (
    <Stack spacing={10}>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          title="Subscription"
          size="xs"
          description="Manage your subscription to PostDaddy."
        />
        <ManageSubscriptionsView />
      </Stack>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          title="Limits"
          size="xs"
          description="Check your usage for the current month."
        />
        <LimitsCard />
      </Stack>
    </Stack>
  );
};
