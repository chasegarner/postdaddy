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
  const filterOn = selectedOptions.length > 0;

  return (
    <Popover matchWidth={matchWidth ?? true} placement="bottom">
      <PopoverTrigger>{children}</PopoverTrigger>
      <Portal>
        <PopoverContent width="inherit" maxH="300px" overflowY="auto">
          <PopoverHeader>
            <HStack align="center" justify="space-between" my={2} px={2}>
              <Text fontSize="sm" fontWeight="semibold">
                {title}
              </Text>
              {filterOn && (
                <Button
                  colorScheme="blue"
                  fontWeight="semibold"
                  onClick={() => onOptionsChange([])}
                  size="sm"
                  variant="link"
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
                  checked={selectedOptions.includes(option.value)}
                  key={option.value}
                  onOnlySelect={(value) => onOptionsChange([value])}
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
                  option={option}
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
      _hover={{
        backgroundColor: "blackAlpha.100",
        borderRadius: "lg",
      }}
      align="center"
      onMouseOut={() => setIsActive(false)}
      onMouseOver={() => setIsActive(true)}
      px={2}
      width="100%"
    >
      <Checkbox
        flex={1}
        isChecked={checked}
        onChange={() => onSelect(option.value, checked)}
        py={1}
      >
        {option.displayName}
      </Checkbox>
      {isActive && (
        <Button
          colorScheme="blue"
          fontWeight="semibold"
          onClick={() => onOnlySelect(option.value)}
          size="sm"
          variant="link"
        >
          only
        </Button>
      )}
    </HStack>
  );
}
