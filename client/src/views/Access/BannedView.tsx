import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function BannedView(props: Props) {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Text fontSize="3xl" fontWeight="semibold">
        Banned
      </Text>
      <Text align="center" maxW="lg">
        <Box display="inline" fontWeight="medium">
          r/{props.subredditName}
        </Box>{" "}
        has been banned by Reddit. Unable to load this content.
      </Text>
    </Stack>
  );
}
