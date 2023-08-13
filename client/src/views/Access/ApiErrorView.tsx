import { Center, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";

interface Props {
  subredditName: string;
}

export function ApiErrorView(props: Props) {
  return (
    <Center height="32">
      <Stack align="center" mt={8} spacing={4}>
        <Icon as={FaExclamationTriangle} boxSize="10" />
        <Stack align="center" spacing={2}>
          <Text fontWeight="medium" textAlign="center">
            PostDaddy encountered an error loading data for{" "}
            <Text as="span" fontWeight="bold">
              r/{props.subredditName}
            </Text>
            .
          </Text>
          <Text>Please try again later.</Text>
        </Stack>
      </Stack>
    </Center>
  );
}
