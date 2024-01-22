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
  showNotification,
  showErrorNotification,
} from "../../context/NotificationContext";

export function RevokeCompOfferView() {
  const toast = useToast();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const buttonDisabled = emailAddress.trim() === "";

  async function revokeCompOffer() {
    setLoading(true);

    const [success, response] = await adminRevokeCompOffer(emailAddress);

    if (success) {
      showNotification(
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
      showErrorNotification(toast, "Failed to revoke offer", response);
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
              isReadOnly={loading}
              name="email"
              onChange={(e) => setEmailAddress(e.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  revokeCompOffer();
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
            loadingText="Sending..."
            onClick={revokeCompOffer}
          >
            Revoke Offer
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
