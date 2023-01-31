import { Grid, GridItem, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { EditSubscriptionCard } from "./components/EditSubscriptionCard";
import { PaymentMethodCard } from "./components/PaymentMethodCard";

export function ManageSubscriptionsView() {
  return (
    <Stack spacing={6}>
      <Grid
        templateColumns={{ base: "1fr", lg: "3fr 2fr", xl: "7fr 3fr" }}
        gridAutoRows="1fr"
        gap={6}
      >
        <GridItem>
          <EditSubscriptionCard height={"100%"} />
        </GridItem>
        <GridItem>
          <PaymentMethodCard height={{ base: "inherit", lg: "100%" }} />
        </GridItem>
      </Grid>
    </Stack>
  );
}
