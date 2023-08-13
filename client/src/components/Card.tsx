import { Box, BoxProps, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";

export function Card(props: BoxProps) {
  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      p={{ base: "4", md: "8" }}
      rounded="lg"
      {...props}
    />
  );
}
