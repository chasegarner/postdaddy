import { Center, Spinner, Stack } from "@chakra-ui/react";
import React from "react";

export const LoadingView = () => {
  return (
    <Center minHeight={"100vh"}>
      <Spinner size={"xl"} />
    </Center>
  );
};

export function FlexLoadingView() {
  return (
    <Stack flex={1} height="100%" justify="center" align={"center"}>
      <Spinner size="xl" />
    </Stack>
  );
}
