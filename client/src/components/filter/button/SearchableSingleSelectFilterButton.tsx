import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiX } from "react-icons/fi";
import { SearchableRadioPopover } from "../popover/SearchableRadioPopover";

interface SelectionOption {
  label: string;
  value: string;
}

interface Props {
  unselectedLabel: string;
  selectedOption: SelectionOption | undefined;
  getOptions: (query: string) => SelectionOption[] | undefined | "error";
  onSelect: (option: SelectionOption | undefined) => void;
  size?: ButtonProps["size"];
}

export function SearchableSingleSelectFilterButton(props: Props) {
  const { unselectedLabel, selectedOption, getOptions, onSelect, size } = props;

  if (selectedOption !== undefined) {
    return (
      <HStack spacing={0}>
        <SearchableRadioPopover
          closeOnSelect
          getOptions={getOptions}
          matchWidth={false}
          onOptionChange={(option) => {
            onSelect(option);
          }}
          selectedOption={selectedOption?.value}
          size={size}
        >
          <Button borderRightRadius={0} colorScheme="blue" flex={1} size={size}>
            {selectedOption.label}
          </Button>
        </SearchableRadioPopover>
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
    <SearchableRadioPopover
      closeOnSelect
      getOptions={getOptions}
      matchWidth={false}
      onOptionChange={(option) => {
        onSelect(option);
      }}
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
    </SearchableRadioPopover>
  );
}
