import { Center, Spinner } from "@chakra-ui/react";
import React from "react";

export function PostLoadingSpinner() {
  return (
    <Center height={{ base: "50vh", lg: "90vh" }}>
      <Spinner size="xl" />
    </Center>
  );
}
