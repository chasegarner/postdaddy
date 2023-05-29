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
          options={options}
          selectedOption={selectedOption?.value}
          onOptionChange={(option) => {
            onSelect(option);
          }}
          closeOnSelect={true}
          matchWidth={false}
          size={size}
        >
          <Button flex={1} colorScheme="blue" size={size} borderRightRadius={0}>
            {selectedOption.label}
          </Button>
        </RadioPopover>
        <IconButton
          aria-label="Clear selection"
          colorScheme="blue"
          size={size}
          borderLeft={"1px"}
          borderColor={"whiteAlpha.200"}
          borderLeftRadius={0}
          icon={<FiX />}
          onClick={() => onSelect(undefined)}
        />
      </HStack>
    );
  }
  return (
    <RadioPopover
      options={options}
      selectedOption={undefined}
      onOptionChange={(option) => {
        onSelect(option);
      }}
      closeOnSelect={true}
      matchWidth={false}
      size={size}
    >
      <Button
        backgroundColor={"transparent"}
        onClick={() => {}}
        borderColor={"chakra-border-color"}
        borderWidth="1px"
        size={size}
        rightIcon={<ChevronDownIcon />}
      >
        {unselectedLabel}
      </Button>
    </RadioPopover>
  );
}
