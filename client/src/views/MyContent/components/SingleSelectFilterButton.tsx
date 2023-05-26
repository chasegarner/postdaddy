import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { RadioPopover } from "../../../components/RadioPopover";
import { FiX } from "react-icons/fi";

interface SelectionOption {
  label: string;
  value: string;
}

interface Props {
  unselectedLabel: string;
  options: SelectionOption[];
  onSelect: (option: SelectionOption) => void;
  size?: ButtonProps["size"];
}

export function SingleSelectFilterButton(props: Props) {
  const { unselectedLabel, options, onSelect, size } = props;

  const [selectedFilter, setSelectedFilter] = React.useState<
    SelectionOption | undefined
  >();

  if (selectedFilter !== undefined) {
    return (
      <HStack spacing={0}>
        <RadioPopover
          options={options}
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
        </RadioPopover>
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
    <RadioPopover
      options={options}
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
    </RadioPopover>
  );
}
