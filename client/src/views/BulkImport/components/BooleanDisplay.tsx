import { Icon } from "@chakra-ui/react";
import React from "react";
import { FaCheck, FaMinus, FaTimes } from "react-icons/fa";

interface Props {
  value: boolean | undefined;
}

export function BooleanDisplay(props: Props) {
  if (props.value) {
    return <Icon as={FaCheck} />;
  } else if (props.value === false) {
    return <Icon as={FaTimes} />;
  }
  return <Icon as={FaMinus} />;
}
