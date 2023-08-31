import { Center, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subreddit: string;
}

export function NoContentView(props: Props) {
  return (
    <Center>
      <Stack
        spacing={2}
        align="center"
        height="25vh"
        justify="center"
        maxW="2xl"
      >
        <Heading size="sm">No Content</Heading>
        <Text align="center" maxW="lg">
          <Text as="span" fontWeight="medium">
            r/{props.subreddit}
          </Text>{" "}
          has no content in the selected timeframe, or it may be a text-only
          subreddit.
        </Text>
      </Stack>
    </Center>
  );
}
