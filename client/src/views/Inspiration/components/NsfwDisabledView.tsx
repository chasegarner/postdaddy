import { Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";

export function NsfwDisabledView() {
  return (
    <Stack align="center" height="25vh" justify="center">
      <Heading size="sm">NSFW content is disabled.</Heading>
      <Text textAlign="center">
        To enable it, go to settings and toggle the &quot;Display NSFW content
        in Inspiration view&quot; setting.
      </Text>
    </Stack>
  );
}
