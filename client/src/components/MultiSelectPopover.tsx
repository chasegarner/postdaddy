import {
  Box,
  BoxProps,
  Button,
  Checkbox,
  HStack,
  Icon,
  ListItem,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Stack,
  Text,
  UnorderedList,
} from "@chakra-ui/react";
import React from "react";
import { FaChevronDown } from "react-icons/fa";

interface Props extends BoxProps {
  title: string;
}

export function MultiSelectPopover(props: Props) {
  const { title, ...boxProps } = props;

  const [filterOn, setFilterOn] = React.useState(false);

  return (
    <Popover placement="bottom" matchWidth>
      <PopoverTrigger>
        <PopoverButton title={title} {...boxProps} />
      </PopoverTrigger>
      <Portal>
        <PopoverContent width={"inherit"}>
          <PopoverHeader>
            <HStack px={2} my={2} align={"center"} justify="space-between">
              <Text fontSize={"sm"} fontWeight={"semibold"}>
                {title}
              </Text>
              {filterOn && (
                <Button
                  fontWeight={"semibold"}
                  size={"sm"}
                  colorScheme={"blue"}
                  variant="link"
                >
                  Clear
                </Button>
              )}
            </HStack>
          </PopoverHeader>
          <PopoverBody mb={2}>
            <Stack>
              <CheckboxButton />
              <CheckboxButton />
              <CheckboxButton />
              <CheckboxButton />
            </Stack>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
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

function CheckboxButton() {
  const [isActive, setIsActive] = React.useState(false);

  return (
    <HStack
      px={2}
      _hover={{
        backgroundColor: "blackAlpha.100",
        borderRadius: "lg",
      }}
      align={"center"}
      onMouseOver={() => setIsActive(true)}
      onMouseOut={() => setIsActive(false)}
      width={"100%"}
    >
      <Checkbox py={1} flex={1}>
        Something
      </Checkbox>
      {isActive && (
        <Button
          fontWeight={"semibold"}
          size={"sm"}
          colorScheme={"blue"}
          variant="link"
        >
          only
        </Button>
      )}
    </HStack>
  );
}
