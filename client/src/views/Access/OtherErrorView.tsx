import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function OtherErrorView(props: Props) {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Text fontSize="3xl" fontWeight="semibold">
        Error
      </Text>
      <Text align="center" maxW="lg">
        Could not load{" "}
        <Box display="inline" fontWeight="medium">
          r/{props.subredditName}
        </Box>
        {". "}
        Please try again later.
      </Text>
    </Stack>
  );
}
