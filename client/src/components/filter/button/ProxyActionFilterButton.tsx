import { ChevronDownIcon } from "@chakra-ui/icons";
import { Button, ButtonProps, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiX } from "react-icons/fi";
import { useIsDesktop } from "../../../hooks/desktop";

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
  const isDesktop = useIsDesktop();

  if (selectedOption !== undefined) {
    return (
      <HStack spacing={0}>
        <Button
          borderRightRadius={0}
          colorScheme="blue"
          flex={1}
          onClick={onClick}
          size={size}
          pl={isDesktop ? undefined : 16}
        >
          {selectedOption.label}
        </Button>
        <IconButton
          minW={isDesktop ? 10 : 16}
          aria-label="Clear selection"
          borderLeft="1px"
          borderColor="whiteAlpha.300"
          borderLeftRadius={0}
          colorScheme="blue"
          icon={<FiX />}
          onClick={() => onClear(selectedOption.value)}
          size={size}
        />
      </HStack>
    );
  }
  return (
    <Button
      backgroundColor="transparent"
      borderColor="chakra-border-color"
      borderWidth="1px"
      onClick={onClick}
      rightIcon={<ChevronDownIcon />}
      size={size}
    >
      {unselectedLabel}
    </Button>
  );
}
