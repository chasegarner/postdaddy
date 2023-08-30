import { Icon, Tooltip } from "@chakra-ui/react";
import React from "react";
import { FiAlertTriangle } from "react-icons/fi";

interface Props {
  helpContent: string;
}

export function HelpCircle(props: Props) {
  return (
    <Tooltip label={props.helpContent}>
      <span>
        <Icon as={FiAlertTriangle} strokeWidth="3" />
      </span>
    </Tooltip>
  );
}
