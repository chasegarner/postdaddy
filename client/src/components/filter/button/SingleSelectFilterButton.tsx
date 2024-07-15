import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { RadioPopover } from "@/components/filter/popover/RadioPopover";
import { FiX } from "react-icons/fi";
import { useIsDesktop } from "@/hooks/desktop";

interface SelectionOption {
  label: string | React.ReactElement;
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

  const isDesktop = useIsDesktop();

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
          <Button
            borderRightRadius={0}
            colorScheme="blue"
            flex={1}
            size={size}
            pl={isDesktop ? undefined : 16}
          >
            {selectedOption.label}
          </Button>
        </RadioPopover>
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
        rightIcon={<ChevronDownIcon />}
        size={size}
      >
        {unselectedLabel}
      </Button>
    </RadioPopover>
  );
}
