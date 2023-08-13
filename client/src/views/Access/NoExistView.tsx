import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function NoExistView(props: Props) {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Text fontSize="3xl" fontWeight="semibold">
        Not Found
      </Text>
      <Text align="center" maxW="lg">
        <Box display="inline" fontWeight="medium">
          r/{props.subredditName}
        </Box>{" "}
        does not exist. Check your spelling and try again.
      </Text>
    </Stack>
  );
}
