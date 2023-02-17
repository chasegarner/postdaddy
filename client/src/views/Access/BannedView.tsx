import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function BannedView(props: Props) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        Banned
      </Text>
      <Text maxW="lg" align={"center"}>
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subredditName}
        </Box>{" "}
        has been banned by Reddit. Unable to load this content.
      </Text>
    </Stack>
  );
}
