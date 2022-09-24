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
  undoCancelSubscription,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";

export function ManageSubscriptionsView() {
  const { showModal } = useActionModal();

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
        description="Upgrade or downgrade your personal Agent subscription."
      />
      <OptionCard
        title="Cancel Subscription"
        description="Cancel your current Agent subscription."
      />
      {/* <OptionCard title="Create Business Subscription" description="Create a new business subscription to create a team."/> */}
    </Stack>
  );
}

interface OptionCardProps {
  title: string;
  description: string;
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
