import { Grid, GridItem, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { EditSubscriptionCard } from "./components/EditSubscriptionCard";
import { PaymentMethodCard } from "./components/PaymentMethodCard";
import { useIsDesktop } from "../../hooks/desktop";

export function ManageSubscriptionsView() {
  const isDesktop = useIsDesktop();

  return (
    <Stack spacing={6}>
      <Grid
        templateColumns={{ base: "1fr", lg: "3fr 2fr", xl: "7fr 3fr" }}
        gridAutoRows={isDesktop ? "1fr" : undefined}
        gap={6}
      >
        <GridItem>
          <EditSubscriptionCard height={"100%"} />
        </GridItem>
        <GridItem>
          <PaymentMethodCard height={"100%"} />
        </GridItem>
      </Grid>
    </Stack>
  );
}
