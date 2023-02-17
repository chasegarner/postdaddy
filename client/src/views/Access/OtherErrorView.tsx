import { Box, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface Props {
  subredditName: string;
}

export function OtherErrorView(props: Props) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        Error
      </Text>
      <Text maxW="lg" align={"center"}>
        Could not load{" "}
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subredditName}
        </Box>
        {". "}
        Please try again later.
      </Text>
    </Stack>
  );
}
