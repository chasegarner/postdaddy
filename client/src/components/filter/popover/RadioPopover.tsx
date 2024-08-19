import {
  HStack,
  Popover,
  PopoverBody,
  PopoverBodyProps,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  RadioGroup,
  RadioProps,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import React from "react";
import { RadioPopoverButton } from "./common";

export interface RadioOption {
  label: string;
  value: string;
}

interface Props {
  title?: string;
  options: RadioOption[];
  defaultOptionTitle?: string;
  selectedOption: string | undefined;
  children: React.ReactNode;
  onOptionChange: (selectedOption: RadioOption | undefined) => void;
  matchWidth?: boolean;
  closeOnSelect?: boolean;
  size?: RadioProps["size"];
}

export function RadioPopover(props: Props) {
  const {
    title,
    children,
    options,
    defaultOptionTitle,
    selectedOption,
    onOptionChange,
    matchWidth,
    closeOnSelect,
    size,
  } = props;

  const { onOpen, onClose, isOpen } = useDisclosure();

  const popoverStyles: PopoverBodyProps = {
    mb: 2,
  };

  if (title === undefined) {
    popoverStyles.mt = 2;
  }

  return (
    <Popover
      isOpen={isOpen}
      matchWidth={matchWidth ?? true}
      onClose={onClose}
      onOpen={onOpen}
      placement="bottom-start"
    >
      <PopoverTrigger>{children}</PopoverTrigger>
      <Portal>
        <PopoverContent width="inherit" maxH="300px" overflowY="auto">
          {title !== undefined && (
            <PopoverHeader>
              <HStack align="center" justify="space-between" my={2} px={2}>
                <Text fontSize="sm" fontWeight="semibold">
                  {title}
                </Text>
              </HStack>
            </PopoverHeader>
          )}
          <PopoverBody {...popoverStyles}>
            <RadioGroup>
              <Stack>
                {defaultOptionTitle === undefined && options.length === 0 && (
                  <Text
                    color="gray.500"
                    cursor="default"
                    fontSize="sm"
                    px={2}
                    userSelect="none"
                  >
                    No options
                  </Text>
                )}
                {defaultOptionTitle !== undefined && (
                  <RadioPopoverButton
                    checked={selectedOption === undefined}
                    key="_all"
                    onSelect={(value) => {
                      onOptionChange(
                        value?.value === undefined ? undefined : value,
                      );
                      if (closeOnSelect) {
                        onClose();
                      }
                    }}
                    option={{
                      label: defaultOptionTitle,
                      value: undefined,
                    }}
                    size={size}
                  />
                )}
                {options.map((option) => (
                  <RadioPopoverButton
                    checked={selectedOption === option.value}
                    key={option.value}
                    onSelect={(value) => {
                      onOptionChange(value);
                      if (closeOnSelect) {
                        onClose();
                      }
                    }}
                    option={option}
                    size={size}
                  />
                ))}
              </Stack>
            </RadioGroup>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
