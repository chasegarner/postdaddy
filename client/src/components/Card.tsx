import { Box, BoxProps, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";

export const Card = (props: BoxProps) => (
  <Box
    bg="bg-surface"
    boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    rounded="lg"
    p={{ base: "4", md: "8" }}
    {...props}
  />
);
