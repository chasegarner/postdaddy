import {
  Button,
  FormControl,
  FormLabel,
  HStack,
  Input,
  Radio,
  RadioGroup,
  Select,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { PaymentPeriod } from "../../model/subscriptions";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";
import { adminSendUserCompOffer } from "../../api/subscriptions";

type KnownSubscriptionType = "basic" | "standard" | "premium";

export function GrantCompOfferView() {
  const toast = useToast();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [tier, setTier] = React.useState<KnownSubscriptionType>("basic");
  const [period, setPeriod] = React.useState<PaymentPeriod>("monthly");
  const [loading, setLoading] = React.useState(false);

  function clearForm() {
    setEmailAddress("");
    setTier("basic");
    setPeriod("monthly");
  }

  async function sendCompOffer() {
    setLoading(true);

    const [success, response] = await adminSendUserCompOffer(
      emailAddress,
      tier,
      period,
    );

    if (success) {
      generateNotification(
        {
          title: "Offer Sent",
          description: `Complimentary subscription offer sent to user "${emailAddress}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      clearForm();
    } else {
      showApiError(toast, "Failed to send offer", response);
    }

    setLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Gift a subscription offer to a user."
        size="xs"
        title="Grant Complimentary Subscription"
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
          <FormControl>
            <FormLabel>Tier</FormLabel>
            <Select
              onChange={(e) => setTier(e.target.value as KnownSubscriptionType)}
              value={tier}
            >
              <option value="basic">Hobbyist</option>
              <option value="standard">Professional</option>
              <option value="premium">Small Business</option>
            </Select>
          </FormControl>
          <FormControl>
            <FormLabel>Period</FormLabel>
            <RadioGroup
              onChange={(value) => setPeriod(value as PaymentPeriod)}
              value={period}
            >
              <HStack spacing={6}>
                <Radio value="monthly">Monthly</Radio>
                <Radio value="annual">Annual</Radio>
              </HStack>
            </RadioGroup>
          </FormControl>
          <Button
            onClick={sendCompOffer}
            isLoading={loading}
            loadingText="Sending..."
          >
            Send Offer
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
