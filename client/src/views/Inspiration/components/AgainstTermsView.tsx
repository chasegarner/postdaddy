import { Center, Heading, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";

interface Props {
  subredditName: string;
}

export function AgainstTermsView(props: Props) {
  const { subredditName } = props;
  return (
    <Center>
      <Stack
        spacing={2}
        align="center"
        height="25vh"
        justify="center"
        maxW="2xl"
      >
        <Icon mb={1} as={FaExclamationTriangle} boxSize="10" />
        <Heading textAlign={"center"} size="sm">
          Cannot display content for r/{subredditName}
        </Heading>
        <Text lineHeight={1.5} textAlign="center">
          Displaying NSFW content from Reddit is against the Reddit API terms of
          service.
        </Text>
      </Stack>
    </Center>
  );
}
