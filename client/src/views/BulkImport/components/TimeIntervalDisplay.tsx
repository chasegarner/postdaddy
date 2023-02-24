import { Icon } from "@chakra-ui/react";
import React from "react";
import { FaMinus } from "react-icons/fa";

interface Props {
  hours: number | undefined;
}

export function TimeInvervalDisplay(props: Props) {
  if (props.hours === undefined) {
    return <Icon as={FaMinus} />;
  }

  if (props.hours < 24) {
    return <>{`${props.hours} hour${props.hours === 1 ? "" : "s"}`}</>;
  }
  const days = Math.floor(props.hours / 24);
  const hours = props.hours % 24;

  if (hours === 0) {
    return <>{`${days} day${days === 1 ? "" : "s"}`}</>;
  }

  return (
    <>{`${days} day${days === 1 ? "" : "s"}, ${hours} hour${
      hours === 1 ? "" : "s"
    }`}</>
  );
}
