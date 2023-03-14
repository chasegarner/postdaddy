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
} from "@chakra-ui/react";
import React from "react";

export interface MultiSelectOption {
  displayName: string;
  value: string | null;
}

interface Props {
  title: string;
  options: MultiSelectOption[];
  selectedOption: string | null;
  children: React.ReactNode;
  onOptionChange: (selectedOption: string | null) => void;
  matchWidth?: boolean;
}

export function RadioPopover(props: Props) {
  const {
    title,
    children,
    options,
    selectedOption,
    onOptionChange,
    matchWidth,
  } = props;

  return (
    <Popover placement="bottom" matchWidth={matchWidth ?? true}>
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
                      displayName: "All",
                      value: null,
                    }}
                    checked={selectedOption === null}
                    onSelect={(value) => {
                      onOptionChange(value);
                    }}
                  />
                  {options.map((option) => (
                    <RadioButton
                      key={option.value}
                      option={option}
                      checked={selectedOption === option.value}
                      onSelect={(value) => {
                        onOptionChange(value);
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
  onSelect: (value: string | null) => void;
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
