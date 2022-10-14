import {
  Box,
  Button,
  Icon,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { FaChevronRight } from "react-icons/fa";
import {
  cancelSubscription,
  initiatePaymentMethodChange,
  undoCancelSubscription,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import { useStripeContext } from "../../context/StripeContext";

export function ManageSubscriptionsView() {
  const { showModal } = useActionModal();

  const stripeContext = useStripeContext();

  return (
    <Stack spacing={3}>
      <Button
        onClick={() =>
          showModal({
            title: "Cancel Subscription?",
            children: <Text>This will downgrade you!</Text>,
            action: () => {
              undoCancelSubscription();
            },
            actionButtonText: "Cancel Subscription",
          })
        }
      />
      <Text>
        You're currently subscribed to the [] plan for [] a month/year. The next
        renewal date is [].
      </Text>
      <OptionCard
        title="Change Subscription"
        description="Upgrade or downgrade your personal PostWiz subscription."
      />
      <OptionCard
        title="Update Payment Method"
        description="Change the payment method on your subscription."
        onClick={async () => {
          const [success, response] = await initiatePaymentMethodChange();
          if (!success || !stripeContext.state.stripe) {
            alert("Could not load checkout session");
            return;
          }
          const { error } = await stripeContext.state.stripe.redirectToCheckout(
            {
              sessionId: response.session_id,
            }
          );

          if (error) {
            alert(error.message);
          }
        }}
      />
      <OptionCard
        title="Cancel Subscription"
        description="Cancel your current PostWiz subscription."
      />
      {/* <OptionCard title="Create Business Subscription" description="Create a new business subscription to create a team."/> */}
    </Stack>
  );
}

interface OptionCardProps {
  title: string;
  description: string;
  onClick?: () => void;
}

export function OptionCard(props: OptionCardProps) {
  return (
    <Stack
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius="xl"
      bgColor={"bg-surface"}
      py="6"
      cursor="pointer"
      direction="row"
      px="6"
      onClick={props.onClick}
    >
      <Box flex="1">
        <Text color="emphasized" fontWeight="medium" fontSize="md">
          {props.title}
        </Text>
        <Text color="muted" fontSize="sm">
          {props.description}
        </Text>
      </Box>
      <Icon as={FaChevronRight}></Icon>
    </Stack>
  );
}
