import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function PrivateView(props: Props) {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Text fontSize="3xl" fontWeight="semibold">
        Private
      </Text>
      <Text align="center" maxW="lg">
        <Box display="inline" fontWeight="medium">
          r/{props.subredditName}
        </Box>{" "}
        is private. Cannot load this content.
      </Text>
    </Stack>
  );
}
