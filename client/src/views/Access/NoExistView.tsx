import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function NoExistView(props: Props) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        Not Found
      </Text>
      <Text maxW="lg" align={"center"}>
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subredditName}
        </Box>{" "}
        does not exist. Check your spelling and try again.
      </Text>
    </Stack>
  );
}
