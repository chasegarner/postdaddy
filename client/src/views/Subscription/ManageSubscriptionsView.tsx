import { Grid, GridItem, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { EditSubscriptionCard } from "./components/EditSubscriptionCard";
import { PaymentMethodCard } from "./components/PaymentMethodCard";

export function ManageSubscriptionsView() {
  return (
    <Stack>
      <Grid
        templateColumns={{ base: "1fr", lg: "3fr 2fr", xl: "7fr 3fr" }}
        gridAutoRows="1fr"
        gap={"5"}
      >
        <GridItem>
          <EditSubscriptionCard />
        </GridItem>
        <GridItem>
          <PaymentMethodCard height={"100%"} />
        </GridItem>
      </Grid>
      <Card>
        <Text>Invoices</Text>
      </Card>
    </Stack>
  );
}
