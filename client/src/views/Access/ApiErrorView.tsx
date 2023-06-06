import { Center, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";

interface Props {
  subredditName: string;
}

export function ApiErrorView(props: Props) {
  return (
    <Center height="32">
      <Stack spacing={4} mt={8} align={"center"}>
        <Icon boxSize={"10"} as={FaExclamationTriangle} />
        <Stack align={"center"} spacing={2}>
          <Text textAlign={"center"} fontWeight={"medium"}>
            PostDaddy encountered an error loading data for{" "}
            <Text as="span" fontWeight={"bold"}>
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
