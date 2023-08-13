import { Center, Spinner, Stack } from "@chakra-ui/react";
import React from "react";

export function LoadingView() {
  return (
    <Center minHeight="100vh">
      <Spinner size="xl" />
    </Center>
  );
}

export function FlexLoadingView() {
  return (
    <Stack align="center" flex={1} height="100%" justify="center">
      <Spinner size="xl" />
    </Stack>
  );
}
