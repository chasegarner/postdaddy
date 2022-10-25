import { Icon, Tooltip } from "@chakra-ui/react";
import React from "react";
import { FiAlertTriangle } from "react-icons/fi";

interface Props {
  helpContent: string;
}

export function HelpCircle(props: Props) {
  return (
    <Tooltip hasArrow label={props.helpContent}>
      <span>
        <Icon strokeWidth={"3"} as={FiAlertTriangle}></Icon>
      </span>
    </Tooltip>
  );
}
