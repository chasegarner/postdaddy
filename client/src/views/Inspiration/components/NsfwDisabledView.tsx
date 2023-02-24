import { Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";

export function NsfwDisabledView() {
  return (
    <Stack flex="1">
      <Heading pt="10" textAlign={"center"} size={"md"}>
        NSFW content is disabled.
      </Heading>
      <Text fontSize={"xl"} textAlign={"center"}>
        To enable it, go to settings and toggle the "Display NSFW content in
        Inspiration view" setting.
      </Text>
    </Stack>
  );
}
