import { Center, Icon, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaExclamationCircle } from "react-icons/fa";

interface Props {
  subredditName: string;
}

export function TimedOutView(props: Props) {
  return (
    <Center height="32">
      <Stack spacing={4} mt={8} align={"center"}>
        <Icon boxSize={"10"} as={FaExclamationCircle} />
        <Stack align={"center"} spacing={2}>
          <Text fontWeight={"medium"}>
            PostDaddy could not load data for{" "}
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
