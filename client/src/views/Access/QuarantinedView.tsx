import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function QuarantinedView(props: Props) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        Quarantined
      </Text>
      <Text maxW="lg" align={"center"}>
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subredditName}
        </Box>{" "}
        has been quarantined by Reddit admins. Cannot load this content.
      </Text>
    </Stack>
  );
}
