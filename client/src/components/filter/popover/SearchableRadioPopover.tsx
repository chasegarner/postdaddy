import {
  Input,
  InputGroup,
  InputLeftElement,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  RadioGroup,
  RadioProps,
  Spinner,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import React from "react";
import { FaSearch } from "react-icons/fa";
import { RadioPopoverButton } from "./common";

export interface RadioOption {
  label: string;
  value: string;
}

interface Props {
  query: string;
  setQuery: (query: string) => void;
  getOptions: (query: string) => RadioOption[] | "error" | undefined;
  selectedOption: string | undefined;
  children: React.ReactNode;
  onOptionChange: (selectedOption: RadioOption | undefined) => void;
  matchWidth?: boolean;
  closeOnSelect?: boolean;
  size?: RadioProps["size"];
}

export function SearchableRadioPopover(props: Props) {
  const {
    query,
    setQuery,
    children,
    getOptions,
    selectedOption,
    onOptionChange,
    matchWidth,
    closeOnSelect,
    size,
  } = props;

  const { onOpen, onClose, isOpen } = useDisclosure();

  const inputRef = React.useRef<HTMLInputElement>(null);

  const options = getOptions(query.toLowerCase());

  return (
    <Popover
      initialFocusRef={inputRef}
      isOpen={isOpen}
      matchWidth={matchWidth ?? true}
      onClose={onClose}
      onOpen={onOpen}
      placement="bottom-start"
    >
      <PopoverTrigger>{children}</PopoverTrigger>
      <Portal>
        <PopoverContent width="inherit" maxH="300px" overflowY="auto">
          <PopoverHeader>
            <InputGroup>
              <InputLeftElement pointerEvents="none">
                <FaSearch />
              </InputLeftElement>
              <Input
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                onChange={(e) => setQuery(e.target.value)}
                ref={inputRef}
                spellCheck="false"
                value={query}
              />
            </InputGroup>
          </PopoverHeader>
          <PopoverBody mb={2}>
            <RadioGroup>
              <Stack>
                {options === undefined && <Spinner />}
                {options !== undefined && options.length === 0 && (
                  <Text
                    color="gray.500"
                    cursor="default"
                    fontSize="sm"
                    pt={2}
                    px={2}
                    userSelect="none"
                  >
                    No results
                  </Text>
                )}
                {options !== undefined &&
                  options !== "error" &&
                  options !== undefined &&
                  options.length > 0 &&
                  options.map((option) => (
                    <RadioPopoverButton
                      checked={selectedOption === option.value}
                      key={option.value}
                      onSelect={(value) => {
                        onOptionChange(value);
                        if (closeOnSelect) {
                          onClose();
                          setQuery("");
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
