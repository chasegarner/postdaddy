import {
  HStack,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Radio,
  RadioGroup,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import React from "react";

export interface MultiSelectOption {
  displayName: string;
  value: string | undefined;
}

interface Props {
  title: string;
  options: MultiSelectOption[];
  defaultOptionTitle: string;
  selectedOption: string | undefined;
  children: React.ReactNode;
  onOptionChange: (selectedOption: string | undefined) => void;
  matchWidth?: boolean;
  closeOnSelect?: boolean;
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
  } = props;

  const { onOpen, onClose, isOpen } = useDisclosure();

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
          <PopoverHeader>
            <HStack px={2} my={2} align={"center"} justify="space-between">
              <Text fontSize={"sm"} fontWeight={"semibold"}>
                {title}
              </Text>
            </HStack>
          </PopoverHeader>
          <PopoverBody mb={2}>
            {
              <RadioGroup>
                <Stack>
                  <RadioButton
                    key={"_all"}
                    option={{
                      displayName: defaultOptionTitle,
                      value: undefined,
                    }}
                    checked={selectedOption === undefined}
                    onSelect={(value) => {
                      onOptionChange(value);
                      if (closeOnSelect) {
                        onClose();
                      }
                    }}
                  />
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
  option: MultiSelectOption;
  checked: boolean;
  onSelect: (value: string | undefined) => void;
}

function RadioButton(props: RadioButtonProps) {
  const { option, checked, onSelect } = props;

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
        onChange={(e) => onSelect(option.value)}
        py={1}
        flex={1}
        isChecked={checked}
      >
        {option.displayName}
      </Radio>
    </HStack>
  );
}
