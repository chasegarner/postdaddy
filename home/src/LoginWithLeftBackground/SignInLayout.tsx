import { Box, Center, Flex, Text, useBreakpointValue } from "@chakra-ui/react";
import { Link } from "gatsby";
import * as React from "react";

interface Props {
  children: React.ReactNode;
  hidePanel?: boolean;
}

export function SignInLayout(props: Props) {
  const showSidePanel =
    props.hidePanel === true
      ? false
      : useBreakpointValue({ base: false, xl: true }, { fallback: "xl" });
  return (
    <Flex direction={"row"} bgColor={"bg-surface"} minH={"100vh"}>
      <Flex
        minW={showSidePanel ? "md" : "inherit"}
        flex={showSidePanel ? 1 : 2}
        direction={"column"}
      >
        <HeaderLogo />
        <Center flex="1">
          <Box
            mx={showSidePanel ? "8" : "inherit"}
            px="4"
            py="12"
            width="full"
            maxW="md"
          >
            {props.children}
          </Box>
        </Center>
      </Flex>
      {showSidePanel && <Flex flex={2} bgColor={"blue.500"}></Flex>}
    </Flex>
  );
}

function HeaderLogo() {
  return (
    <Flex px={{ base: "4", sm: "12" }} pt="12" as="header">
      <Link to="/">
        <Text fontFamily={"heading"} fontWeight={"semibold"} fontSize={"2xl"}>
          PostDaddy
        </Text>
      </Link>
    </Flex>
  );
}
