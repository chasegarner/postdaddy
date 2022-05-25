import { AddIcon, CheckIcon } from "@chakra-ui/icons";
import { Tag, TagLabel, TagLeftIcon, TagProps } from "@chakra-ui/react";
import React from "react";

interface Props {
  label: string;
  isChecked: boolean;
  colorScheme: TagProps["colorScheme"];
  onClick?: (checked: boolean) => void;
  isDisabled?: boolean;
}

// TODO: https://chakra-ui.com/docs/styled-system/component-hooks/use-checkbox
// This example is more complete and standards compliant.

export function TagCheckbox(props: Props) {
  return (
    <Tag
      size="lg"
      borderRadius="full"
      cursor={"pointer"}
      variant={props.isChecked ? "solid" : "outline"}
      onClick={() => props.onClick?.(!props.isChecked)}
      colorScheme={props.isDisabled === true ? "gray" : props.colorScheme}
    >
      <TagLeftIcon boxSize="12px" as={props.isChecked ? CheckIcon : AddIcon} />
      <TagLabel userSelect={"none"}>{props.label}</TagLabel>
    </Tag>
  );
}
