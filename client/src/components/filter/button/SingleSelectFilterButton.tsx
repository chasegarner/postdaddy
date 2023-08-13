import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { RadioPopover } from "../popover/RadioPopover";
import { FiX } from "react-icons/fi";

interface SelectionOption {
  label: string;
  value: string;
}

interface Props {
  unselectedLabel: string;
  selectedOption: SelectionOption | undefined;
  options: SelectionOption[];
  onSelect: (option: SelectionOption | undefined) => void;
  size?: ButtonProps["size"];
}

export function SingleSelectFilterButton(props: Props) {
  const { unselectedLabel, selectedOption, options, onSelect, size } = props;

  if (selectedOption !== undefined) {
    return (
      <HStack spacing={0}>
        <RadioPopover
          closeOnSelect
          matchWidth={false}
          onOptionChange={(option) => {
            onSelect(option);
          }}
          options={options}
          selectedOption={selectedOption?.value}
          size={size}
        >
          <Button borderRightRadius={0} colorScheme="blue" flex={1} size={size}>
            {selectedOption.label}
          </Button>
        </RadioPopover>
        <IconButton
          aria-label="Clear selection"
          borderColor="whiteAlpha.200"
          borderLeft="1px"
          borderLeftRadius={0}
          colorScheme="blue"
          icon={<FiX />}
          onClick={() => onSelect(undefined)}
          size={size}
        />
      </HStack>
    );
  }
  return (
    <RadioPopover
      closeOnSelect
      matchWidth={false}
      onOptionChange={(option) => {
        onSelect(option);
      }}
      options={options}
      selectedOption={undefined}
      size={size}
    >
      <Button
        backgroundColor="transparent"
        borderColor="chakra-border-color"
        borderWidth="1px"
        onClick={() => {}}
        rightIcon={<ChevronDownIcon />}
        size={size}
      >
        {unselectedLabel}
      </Button>
    </RadioPopover>
  );
}
