import {
  Button,
  FormControl,
  FormLabel,
  Input,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { Card } from "../../components/Card";
import { adminRevokeCompOffer } from "../../api/subscriptions";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";

export function RevokeCompOfferView() {
  const toast = useToast();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function revokeCompOffer() {
    setLoading(true);

    const [success, response] = await adminRevokeCompOffer(emailAddress);

    if (success) {
      generateNotification(
        {
          title: "Offer Revoked",
          description: `Complimentary subscription revoked from user "${emailAddress}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      setEmailAddress("");
    } else {
      showApiError(toast, "Failed to revoke offer", response);
    }
    setLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Revoke a subscription offer from a user."
        size="xs"
        title="Revoke Complimentary Subscription"
      />
      <Card>
        <Stack spacing={4}>
          <FormControl>
            <FormLabel>Email Address</FormLabel>
            <Input
              onChange={(e) => setEmailAddress(e.target.value)}
              name="email"
              type="email"
              placeholder="email"
              value={emailAddress}
            />
          </FormControl>
          <Button
            onClick={revokeCompOffer}
            isLoading={loading}
            loadingText="Sending..."
          >
            Revoke Offer
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
