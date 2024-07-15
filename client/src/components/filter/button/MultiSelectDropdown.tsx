import { Box, BoxProps, HStack, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaChevronDown } from "react-icons/fa";
import {
  MultiSelectOption,
  MultiSelectPopover,
} from "@/components/filter/popover/MultiSelectPopover";

interface Props extends BoxProps {
  title: string;
  selectTitle: string;
  options: MultiSelectOption[];
  selectedOptions: string[];
  onOptionsChange: (selectedOptions: string[]) => void;
}

export function MultiSelectDropdown(props: Props) {
  const {
    title,
    selectTitle,
    options,
    selectedOptions,
    onOptionsChange,
    ...boxProps
  } = props;
  return (
    <MultiSelectPopover
      onOptionsChange={onOptionsChange}
      options={options}
      selectedOptions={selectedOptions}
      title={title}
    >
      <PopoverButton title={selectTitle} {...boxProps} />
    </MultiSelectPopover>
  );
}

interface PopoverButtonProps extends BoxProps {
  title: string;
}

const PopoverButton = React.forwardRef(
  (props: PopoverButtonProps, ref: any) => {
    const { title, ...boxProps } = props;

    return (
      <button style={{ flex: "1" }} type="button">
        <Box
          borderRadius="lg"
          borderColor="chakra-border-color"
          borderWidth="1px"
          ref={ref}
          whiteSpace="nowrap"
          {...boxProps}
        >
          <HStack justify="space-between" px={4} py={2} spacing={10}>
            <Text fontWeight="medium">{title}</Text>
            <Icon as={FaChevronDown} />
          </HStack>
        </Box>
      </button>
    );
  },
);
PopoverButton.displayName = "PopoverButton";
