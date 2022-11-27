import { Box, Center, Flex, Text, useBreakpointValue } from "@chakra-ui/react";
import { Link } from "gatsby";
import * as React from "react";
import { SignInForm } from "./SignInForm";

interface Props {
  children: React.ReactNode;
}

export function SignInScreen() {
  const showSidePanel = useBreakpointValue({ base: false, xl: true });
  return (
    <Flex direction={"row"} bgColor={"bg-surface"} minH={"100vh"}>
      <Flex
        minW={showSidePanel ? "md" : "inherit"}
        flex={showSidePanel ? 1 : 2}
        direction={"column"}
      >
        <HeaderLogo />
        <Center flex="1">
          <SignInForm
            mx={showSidePanel ? "8" : "inherit"}
            px="4"
            py="12"
            width="full"
            maxW="md"
          />
        </Center>
      </Flex>
      {showSidePanel && <Flex flex={2} bgColor={"blue.500"}></Flex>}
    </Flex>
  );
}

function HeaderLogo() {
  return (
    <Flex px="12" pt="12" as="header">
      <Link to="/">
        <Text fontWeight={"semibold"} fontSize={"2xl"}>
          PostDaddy
        </Text>
      </Link>
    </Flex>
  );
}
