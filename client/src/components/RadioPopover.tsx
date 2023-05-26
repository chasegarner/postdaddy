import {
  HStack,
  Popover,
  PopoverBody,
  PopoverBodyProps,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Radio,
  RadioGroup,
  RadioProps,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import React from "react";

export interface RadioOption {
  label: string;
  value: string;
}

interface NullRadioOption {
  label: string;
  value: undefined;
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
      placement="bottom"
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
                  {defaultOptionTitle !== undefined && (
                    <RadioButton
                      key={"_all"}
                      option={{
                        label: defaultOptionTitle,
                        value: undefined,
                      }}
                      checked={selectedOption === undefined}
                      onSelect={(value) => {
                        onOptionChange(
                          value?.value === undefined ? undefined : value
                        );
                        if (closeOnSelect) {
                          onClose();
                        }
                      }}
                    />
                  )}
                  {options.map((option) => (
                    <RadioButton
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

interface RadioButtonProps {
  option: RadioOption | NullRadioOption;
  checked: boolean;
  onSelect: (value: RadioOption | undefined) => void;
  size?: RadioProps["size"];
}

function RadioButton(props: RadioButtonProps) {
  const { option, checked, onSelect, size } = props;

  return (
    <HStack
      px={2}
      _hover={{
        backgroundColor: "blackAlpha.100",
        borderRadius: "lg",
      }}
      align={"center"}
      width={"100%"}
    >
      <Radio
        onChange={(e) =>
          onSelect(option.value === undefined ? undefined : option)
        }
        py={1}
        flex={1}
        isChecked={checked}
        size={size}
      >
        {option.label}
      </Radio>
    </HStack>
  );
}
