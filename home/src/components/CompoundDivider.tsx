import React from "react";
import { Divider, HStack, Text } from "@chakra-ui/react";

interface Props {
  text: string;
}

export function CompoundDivider(props: Props) {
  return (
    <HStack>
      <Divider />
      <Text fontSize={"sm"} color={"gray.500"}>
        {props.text}
      </Text>
      <Divider />
    </HStack>
  );
}
