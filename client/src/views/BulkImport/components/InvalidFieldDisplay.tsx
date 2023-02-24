import { HStack, Text } from "@chakra-ui/react";
import React from "react";
import { HelpCircle } from "../../../components/HelpCircle";

interface Props {
  content: JSX.Element | string | null | undefined;
  errors: string[] | undefined;
}

export function InvalidFieldDisplay(props: Props) {
  if (
    props.content === undefined ||
    props.errors === undefined ||
    props.content === null
  ) {
    return null;
  }
  return (
    <HStack spacing={3}>
      <Text fontWeight={"bold"} color={"red.500"}>
        {typeof props.content === "string" &&
          substituteEmptyStringIfNecessary(props.content)}
        {typeof props.content !== "string" && props.content}
      </Text>
      <HelpCircle helpContent={props.errors.join("; ")} />
    </HStack>
  );
}

function substituteEmptyStringIfNecessary(value: string) {
  if (value.trim() === "") {
    return <Text as="i">{"(empty)"}</Text>;
  }
  return value;
}
