import { Center, Flex, useColorModeValue as mode } from "@chakra-ui/react";
import * as React from "react";
import { SignInForm } from "./SignInForm";

export const SignInScreen = () => (
  <Flex minH={{ base: "auto", md: "100vh" }}>
    <Flex maxW="8xl" mx="auto" width="full">
      <Center flex="1">
        <SignInForm
          px={{ base: "4", md: "8" }}
          py={{ base: "12", md: "48" }}
          width="full"
          maxW="md"
        />
      </Center>
    </Flex>
  </Flex>
);
