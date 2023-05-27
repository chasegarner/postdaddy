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
  getOptions: (query: string) => SelectionOption[];
  onSelect: (option: SelectionOption) => void;
  size?: ButtonProps["size"];
}

export function SearchableSingleSelectFilterButton(props: Props) {
  const { unselectedLabel, getOptions, onSelect, size } = props;

  const [selectedFilter, setSelectedFilter] = React.useState<
    SelectionOption | undefined
  >();

  if (selectedFilter !== undefined) {
    return (
      <HStack spacing={0}>
        <SearchableRadioPopover
          getOptions={getOptions}
          selectedOption={selectedFilter?.value}
          onOptionChange={(option) => {
            setSelectedFilter(option);
          }}
          closeOnSelect={true}
          matchWidth={false}
          size={size}
        >
          <Button colorScheme="blue" size={size} borderRightRadius={0}>
            {selectedFilter.label}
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
          onClick={() => setSelectedFilter(undefined)}
        />
      </HStack>
    );
  }
  return (
    <SearchableRadioPopover
      getOptions={getOptions}
      selectedOption={undefined}
      onOptionChange={(option) => {
        setSelectedFilter(option);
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
