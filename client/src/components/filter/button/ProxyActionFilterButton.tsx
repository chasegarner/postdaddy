import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiX } from "react-icons/fi";

interface SelectionOption {
  label: string;
  value: string;
}

interface Props {
  unselectedLabel: string;
  selectedOption: SelectionOption | undefined;
  onClick: () => void;
  onClear: (selectedValue: string) => void;
  size?: ButtonProps["size"];
}

export function ProxyActionFilterButton(props: Props) {
  const { unselectedLabel, selectedOption, onClick, onClear, size } = props;

  if (selectedOption !== undefined) {
    return (
      <HStack spacing={0}>
        <Button
          onClick={onClick}
          flex={1}
          colorScheme="blue"
          size={size}
          borderRightRadius={0}
        >
          {selectedOption.label}
        </Button>
        <IconButton
          aria-label="Clear selection"
          colorScheme="blue"
          size={size}
          borderLeft={"1px"}
          borderColor={"whiteAlpha.200"}
          borderLeftRadius={0}
          icon={<FiX />}
          onClick={() => onClear(selectedOption.value)}
        />
      </HStack>
    );
  }
  return (
    <Button
      backgroundColor={"transparent"}
      onClick={onClick}
      borderColor={"chakra-border-color"}
      borderWidth="1px"
      size={size}
      rightIcon={<ChevronDownIcon />}
    >
      {unselectedLabel}
    </Button>
  );
}
