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
      borderRadius="full"
      colorScheme={props.isDisabled === true ? "gray" : props.colorScheme}
      cursor="pointer"
      onClick={() => props.onClick?.(!props.isChecked)}
      size="lg"
      variant={props.isChecked ? "solid" : "outline"}
    >
      <TagLeftIcon as={props.isChecked ? CheckIcon : AddIcon} boxSize="12px" />
      <TagLabel userSelect="none">{props.label}</TagLabel>
    </Tag>
  );
}
