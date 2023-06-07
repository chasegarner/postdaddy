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
          getOptions={getOptions}
          selectedOption={selectedOption?.value}
          onOptionChange={(option) => {
            onSelect(option);
          }}
          closeOnSelect={true}
          matchWidth={false}
          size={size}
        >
          <Button colorScheme="blue" size={size} borderRightRadius={0} flex={1}>
            {selectedOption.label}
          </Button>
        </SearchableRadioPopover>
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
    <SearchableRadioPopover
      getOptions={getOptions}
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
    </SearchableRadioPopover>
  );
}
