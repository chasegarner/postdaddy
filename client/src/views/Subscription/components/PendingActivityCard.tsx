import { Stack, Text } from "@chakra-ui/react";
import React from "react";
import { Card } from "../../../components/Card";

function PendingActivityCard() {
  const subscriptionIsEnding = false;
  return (
    <Card>
      <Stack>
        <Text fontSize="lg" fontWeight={"semibold"}>
          Upcoming Payments/Changes
        </Text>
        <Text>The current billing period is start date - end date.</Text>
        {subscriptionIsEnding && (
          <Text>
            Your subscription will not renew after the end date. You'll lose
            access to paid PostDaddy features.
          </Text>
        )}
        {!subscriptionIsEnding && (
          <Text>Your subscription will renew on end date. </Text>
        )}
      </Stack>
    </Card>
  );
}
