import { Box, BoxProps, HStack, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaChevronDown } from "react-icons/fa";
import {
  MultiSelectOption,
  MultiSelectPopover,
} from "../popover/MultiSelectPopover";

interface Props extends BoxProps {
  title: string;
  options: MultiSelectOption[];
  selectedOptions: string[];
  onOptionsChange: (selectedOptions: string[]) => void;
}

export function MultiSelectDropdown(props: Props) {
  const { title, options, selectedOptions, onOptionsChange, ...boxProps } =
    props;
  return (
    <MultiSelectPopover
      onOptionsChange={onOptionsChange}
      options={options}
      selectedOptions={selectedOptions}
      title={title}
    >
      <PopoverButton title={title} {...boxProps} />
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
      <button style={{ flex: "1", maxWidth: "380px" }} type="button">
        <Box borderRightWidth="1px" ref={ref} whiteSpace="nowrap" {...boxProps}>
          <HStack justify="space-between" px={4} py={2} spacing={10}>
            <Stack align="start" spacing={1}>
              <Text fontSize="sm" fontWeight="semibold">
                {title}
              </Text>
              <Text fontSize="xs">Subtext</Text>
            </Stack>
            <Icon as={FaChevronDown} />
          </HStack>
        </Box>
      </button>
    );
  },
);
PopoverButton.displayName = "PopoverButton";
