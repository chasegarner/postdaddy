import { Box, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subreddit: string;
}

export function NoContentView(props: Props) {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Heading size="sm">No Content</Heading>
      <Text align="center" maxW="lg">
        <Text as="span" fontWeight="medium">
          r/{props.subreddit}
        </Text>{" "}
        has no content in the selected timeframe, or it may be a text-only
        subreddit.
      </Text>
    </Stack>
  );
}
