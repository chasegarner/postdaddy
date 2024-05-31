import {
  Button,
  FormControl,
  FormLabel,
  Input,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../context/NotificationContext";
import { adminRevokeSubscriptionPricingTier } from "../../api/subscriptions";

export function RevokeSubscriptionPricingTierView() {
  const toast = useToast();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const buttonDisabled = emailAddress.trim() === "";

  function clearForm() {
    setEmailAddress("");
  }

  async function revokeSubscriptionPricingTier() {
    setLoading(true);

    const [success, response] = await adminRevokeSubscriptionPricingTier(
      emailAddress,
    );

    if (success) {
      showNotification(
        {
          title: "Subscription Pricing Tier Revoked",
          description: `Subscription pricing tier revoked for user "${emailAddress}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      clearForm();
    } else {
      showErrorNotification(
        toast,
        "Subscription Pricing Tier Revoke Failed",
        response,
      );
    }

    setLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Revoke a subscription pricing tier lock from a user."
        size="xs"
        title="Revoke Subscription Pricing Tier"
      />
      <Card>
        <Stack spacing={4}>
          <FormControl>
            <FormLabel>Email Address</FormLabel>
            <Input
              isReadOnly={loading}
              name="email"
              onChange={(e) => setEmailAddress(e.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  revokeSubscriptionPricingTier();
                }
              }}
              placeholder="email"
              type="email"
              value={emailAddress}
            />
          </FormControl>
          <Button
            colorScheme="blue"
            isDisabled={buttonDisabled}
            isLoading={loading}
            loadingText="Revoking..."
            onClick={revokeSubscriptionPricingTier}
          >
            Revoke Tier
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
