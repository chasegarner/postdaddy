import { Center, Flex, useColorModeValue as mode } from "@chakra-ui/react";
import * as React from "react";

interface Props {
  children: React.ReactNode;
}

export function SignInLayout(props: Props) {
  return <Center flex="1">{props.children}</Center>;
}
