import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiX } from "react-icons/fi";
import { SearchableRadioPopover } from "@/components/filter/popover/SearchableRadioPopover";
import { useIsDesktop } from "@/hooks/desktop";

interface SelectionOption {
  label: string;
  value: string;
}

interface Props {
  query: string;
  setQuery: (query: string) => void;
  unselectedLabel: string;
  selectedOption: SelectionOption | undefined;
  getOptions: (query: string) => SelectionOption[] | undefined | "error";
  onSelect: (option: SelectionOption | undefined) => void;
  size?: ButtonProps["size"];
}

export function SearchableSingleSelectFilterButton(props: Props) {
  const {
    unselectedLabel,
    selectedOption,
    getOptions,
    onSelect,
    size,
    query,
    setQuery,
  } = props;

  const isDesktop = useIsDesktop();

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
          query={query}
          selectedOption={selectedOption?.value}
          setQuery={setQuery}
          size={size}
        >
          <Button
            borderRightRadius={0}
            colorScheme="blue"
            flex={1}
            size={size}
            pl={isDesktop ? undefined : 16}
          >
            {selectedOption.label}
          </Button>
        </SearchableRadioPopover>
        <IconButton
          minW={isDesktop ? 10 : 16}
          aria-label="Clear selection"
          borderLeft="1px"
          borderColor="whiteAlpha.300"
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
      query={query}
      selectedOption={undefined}
      setQuery={setQuery}
      size={size}
    >
      <Button
        backgroundColor="transparent"
        borderColor="chakra-border-color"
        borderWidth="1px"
        rightIcon={<ChevronDownIcon />}
        size={size}
      >
        {unselectedLabel}
      </Button>
    </SearchableRadioPopover>
  );
}
