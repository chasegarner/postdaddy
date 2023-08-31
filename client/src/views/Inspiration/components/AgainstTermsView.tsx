import { Center, Heading, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  subredditName: string;
}

export function AgainstTermsView(props: Props) {
  const { subredditName } = props;

  const isDesktop = useIsDesktop();

  return (
    <Center>
      <Stack spacing={2} align="center" justify="center" maxW="2xl">
        <Icon
          mb={1}
          as={FaExclamationTriangle}
          boxSize={isDesktop ? "10" : "8"}
        />
        <Heading textAlign={"center"} size={isDesktop ? "sm" : "xs"}>
          Cannot display content for r/{subredditName}
        </Heading>
        <Text
          fontSize={isDesktop ? "md" : "sm"}
          lineHeight={1.5}
          textAlign="center"
        >
          Displaying NSFW content from Reddit is against the Reddit API terms of
          service.
        </Text>
      </Stack>
    </Center>
  );
}
