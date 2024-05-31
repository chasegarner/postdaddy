import {
  Button,
  FormControl,
  FormLabel,
  Input,
  Select,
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
import { adminLockSubscriptionPricingTier } from "../../api/subscriptions";
import { getPricingTierString } from "../Subscription/components/common";

type KnownSubscriptionPricingTier = "introductory";

export function LockSubscriptionPricingTierView() {
  const toast = useToast();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [tier, setTier] =
    React.useState<KnownSubscriptionPricingTier>("introductory");
  const [loading, setLoading] = React.useState(false);

  const buttonDisabled = emailAddress.trim() === "";

  function clearForm() {
    setEmailAddress("");
    setTier("introductory");
  }

  async function lockSubscriptionPricingTier() {
    setLoading(true);

    const [success, response] = await adminLockSubscriptionPricingTier(
      emailAddress,
      tier,
    );

    if (success) {
      showNotification(
        {
          title: "Subscription Pricing Tier Locked",
          description: `Subscription pricing tier locked for user "${emailAddress}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      clearForm();
    } else {
      showErrorNotification(
        toast,
        "Subscription Pricing Tier Lock Failed",
        response,
      );
    }

    setLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Lock a user to a subscription pricing tier."
        size="xs"
        title="Subscription Pricing Tier Lock"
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
                  lockSubscriptionPricingTier();
                }
              }}
              placeholder="email"
              type="email"
              value={emailAddress}
            />
          </FormControl>
          <FormControl>
            <FormLabel>Pricing Tier</FormLabel>
            <Select
              isReadOnly={loading}
              onChange={(e) =>
                setTier(e.target.value as KnownSubscriptionPricingTier)
              }
              value={tier}
            >
              <option value="introductory">
                {getPricingTierString("introductory")}
              </option>
            </Select>
          </FormControl>
          <Button
            colorScheme="blue"
            isDisabled={buttonDisabled}
            isLoading={loading}
            loadingText="Locking..."
            onClick={lockSubscriptionPricingTier}
          >
            Lock Tier
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
