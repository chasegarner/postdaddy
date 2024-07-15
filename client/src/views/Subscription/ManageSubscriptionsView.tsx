import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Grid,
  GridItem,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { EditSubscriptionCard } from "./components/EditSubscriptionCard";
import { PaymentMethodCard } from "./components/PaymentMethodCard";
import { useIsDesktop } from "../../hooks/desktop";
import { useApplicationData } from "../../context/ApplicationStateContext";

export function ManageSubscriptionsView() {
  const isDesktop = useIsDesktop();
  const { subscription } = useApplicationData();

  return (
    <Stack spacing={6}>
      {subscription.current?.status === "past_due" && (
        <Alert p="6" status="error">
          <Stack spacing={1}>
            <AlertTitle>Your latest payment failed to process.</AlertTitle>
            <AlertDescription fontSize={"sm"}>
              Please update your payment method to avoid losing access to
              PostDaddy. If you've already updated your payment method, you're
              all set. Your renewal will be retried within the next few days.
            </AlertDescription>
          </Stack>
        </Alert>
      )}
      <Grid
        gap={6}
        gridAutoRows={isDesktop ? "1fr" : undefined}
        templateColumns={{ base: "1fr", lg: "3fr 2fr", xl: "7fr 3fr" }}
      >
        <GridItem>
          <EditSubscriptionCard height="100%" />
        </GridItem>
        <GridItem>
          <PaymentMethodCard height="100%" />
        </GridItem>
      </Grid>
    </Stack>
  );
}
