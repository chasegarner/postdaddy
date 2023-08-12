import {
  Button,
  Checkbox,
  HStack,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";

export interface MultiSelectOption {
  displayName: string;
  value: string;
}

interface Props {
  title: string;
  options: MultiSelectOption[];
  selectedOptions: string[];
  children: React.ReactNode;
  onOptionsChange: (selectedOptions: string[]) => void;
  matchWidth?: boolean;
}

export function MultiSelectPopover(props: Props) {
  const {
    title,
    children,
    options,
    selectedOptions,
    onOptionsChange,
    matchWidth,
  } = props;
  const filterOn = selectedOptions.length !== 0;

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
              {filterOn && (
                <Button
                  fontWeight={"semibold"}
                  size={"sm"}
                  colorScheme={"blue"}
                  variant="link"
                  onClick={() => onOptionsChange([])}
                >
                  Clear
                </Button>
              )}
            </HStack>
          </PopoverHeader>
          <PopoverBody mb={2}>
            <Stack>
              {options.map((option) => (
                <CheckboxButton
                  key={option.value}
                  option={option}
                  checked={selectedOptions.includes(option.value)}
                  onSelect={(value, selected) => {
                    if (selected) {
                      onOptionsChange(
                        selectedOptions.filter(
                          (activeOption) => activeOption !== value,
                        ),
                      );
                    } else {
                      onOptionsChange([...selectedOptions, value]);
                    }
                  }}
                  onOnlySelect={(value) => onOptionsChange([value])}
                />
              ))}
            </Stack>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}

interface CheckboxButtonProps {
  option: MultiSelectOption;
  checked: boolean;
  onSelect: (value: string, selected: boolean) => void;
  onOnlySelect: (value: string) => void;
}

function CheckboxButton(props: CheckboxButtonProps) {
  const [isActive, setIsActive] = React.useState(false);

  const { option, checked, onSelect, onOnlySelect } = props;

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
      <Checkbox
        onChange={(e) => onSelect(option.value, checked)}
        py={1}
        flex={1}
        isChecked={checked}
      >
        {option.displayName}
      </Checkbox>
      {isActive && (
        <Button
          fontWeight={"semibold"}
          size={"sm"}
          colorScheme={"blue"}
          variant="link"
          onClick={() => onOnlySelect(option.value)}
        >
          only
        </Button>
      )}
    </HStack>
  );
}
