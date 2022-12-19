import { Box, BoxProps, HStack, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaChevronDown } from "react-icons/fa";
import {
  MultiSelectOption,
  MultiSelectPopover,
} from "../../components/MultiSelectPopover";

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
      title={title}
      options={options}
      selectedOptions={selectedOptions}
      onOptionsChange={onOptionsChange}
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
      <button style={{ flex: "1", maxWidth: "380px" }}>
        <Box
          ref={ref}
          borderRightWidth={"1px"}
          whiteSpace={"nowrap"}
          {...boxProps}
        >
          <HStack spacing={10} px={4} py={2} justify={"space-between"}>
            <Stack spacing={1} align="start">
              <Text fontSize={"sm"} fontWeight={"semibold"}>
                {title}
              </Text>
              <Text fontSize={"xs"}>Subtext</Text>
            </Stack>
            <Icon as={FaChevronDown} />
          </HStack>
        </Box>
      </button>
    );
  }
);
