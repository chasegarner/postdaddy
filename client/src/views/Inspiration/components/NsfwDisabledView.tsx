import { Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";

export function NsfwDisabledView() {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Heading size="sm">NSFW content is disabled.</Heading>
      <Text textAlign={"center"}>
        To enable it, go to settings and toggle the "Display NSFW content in
        Inspiration view" setting.
      </Text>
    </Stack>
  );
}
