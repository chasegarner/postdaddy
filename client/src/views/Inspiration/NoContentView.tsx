import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subreddit: string;
}

export function NoContentView(props: Props) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        No Content
      </Text>
      <Text maxW="lg" align={"center"}>
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subreddit}
        </Box>{" "}
        has no content in the selected timeframe, or it may be a text-only
        subreddit.
      </Text>
    </Stack>
  );
}
