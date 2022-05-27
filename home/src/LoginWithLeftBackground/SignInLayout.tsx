import { Center, Flex, useColorModeValue as mode } from "@chakra-ui/react";
import * as React from "react";

interface Props {
  children: React.ReactNode;
}

export function SignInLayout(props: Props) {
  return (
    <Flex minH={{ base: "auto", md: "100vh" }}>
      <Flex maxW="8xl" mx="auto" width="full">
        <Center flex="1">{props.children}</Center>
      </Flex>
    </Flex>
  );
}
