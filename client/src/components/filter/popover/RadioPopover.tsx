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
      placement="bottom-start"
      onOpen={onOpen}
      onClose={onClose}
      isOpen={isOpen}
      matchWidth={matchWidth ?? true}
    >
      <PopoverTrigger>{children}</PopoverTrigger>
      <Portal>
        <PopoverContent width={"inherit"}>
          {title !== undefined && (
            <PopoverHeader>
              <HStack px={2} my={2} align={"center"} justify="space-between">
                <Text fontSize={"sm"} fontWeight={"semibold"}>
                  {title}
                </Text>
              </HStack>
            </PopoverHeader>
          )}
          <PopoverBody {...popoverStyles}>
            {
              <RadioGroup>
                <Stack>
                  {defaultOptionTitle === undefined && options.length < 1 && (
                    <Text
                      cursor={"default"}
                      userSelect={"none"}
                      color={"gray.500"}
                      fontSize={"sm"}
                      px={2}
                    >
                      No options
                    </Text>
                  )}
                  {defaultOptionTitle !== undefined && (
                    <RadioPopoverButton
                      key={"_all"}
                      option={{
                        label: defaultOptionTitle,
                        value: undefined,
                      }}
                      checked={selectedOption === undefined}
                      onSelect={(value) => {
                        onOptionChange(
                          value?.value === undefined ? undefined : value,
                        );
                        if (closeOnSelect) {
                          onClose();
                        }
                      }}
                      size={size}
                    />
                  )}
                  {options.map((option) => (
                    <RadioPopoverButton
                      key={option.value}
                      option={option}
                      checked={selectedOption === option.value}
                      onSelect={(value) => {
                        onOptionChange(value);
                        if (closeOnSelect) {
                          onClose();
                        }
                      }}
                      size={size}
                    />
                  ))}
                </Stack>
              </RadioGroup>
            }
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
