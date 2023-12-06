import { Grid, GridItem, Stack } from "@chakra-ui/react";
import React from "react";
import { EditSubscriptionCard } from "./components/EditSubscriptionCard";
import { PaymentMethodCard } from "./components/PaymentMethodCard";
import { useIsDesktop } from "../../hooks/desktop";
import { useApplicationContext } from "../../context/UserInfoContext";

export function ManageSubscriptionsView() {
  const isDesktop = useIsDesktop();
  const { subscription } = useApplicationContext();

  return (
    <Stack spacing={6}>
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
