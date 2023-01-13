import { Button, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaRedo } from "react-icons/fa";

export function MainErrorBoundary() {
  return (
    <Stack
      spacing={"8"}
      height={"100vh"}
      backgroundColor={"blue.300"}
      align={"center"}
      justify="center"
    >
      <Stack align={"center"}>
        <Stack align={"center"} spacing={0}>
          <Heading fontWeight={"bold"}>Ouch.</Heading>
          <Text fontSize={"2xl"} fontWeight="medium">
            (That's a bug.)
          </Text>
        </Stack>
        <Stack align={"center"} spacing={1}>
          <Text fontSize={"md"}>
            Our team has been sent the details of the error.
          </Text>
          <Text>We're on it!</Text>
        </Stack>
      </Stack>
      <Button
        leftIcon={<FaRedo />}
        size={"lg"}
        onClick={() => (window.location.href = "/")}
      >
        Reload PostDaddy
      </Button>
    </Stack>
  );
}
