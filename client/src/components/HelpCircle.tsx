import { Icon, Tooltip } from "@chakra-ui/react";
import React from "react";
import { FiHelpCircle } from "react-icons/fi";

interface Props {
  helpContent: string;
}

export function HelpCircle(props: Props) {
  return (
    <Tooltip hasArrow label={props.helpContent}>
      <span>
        <Icon as={FiHelpCircle}></Icon>
      </span>
    </Tooltip>
  );
}
