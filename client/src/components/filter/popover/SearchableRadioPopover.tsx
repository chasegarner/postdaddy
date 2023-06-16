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
    children,
    getOptions,
    selectedOption,
    onOptionChange,
    matchWidth,
    closeOnSelect,
    size,
  } = props;

  const { onOpen, onClose, isOpen } = useDisclosure();

  const [query, setQuery] = React.useState("");

  const inputRef = React.useRef<HTMLInputElement>(null);

  const options = getOptions(query.toLowerCase());

  return (
    <Popover
      placement="bottom-start"
      onOpen={onOpen}
      onClose={onClose}
      isOpen={isOpen}
      matchWidth={matchWidth ?? true}
      initialFocusRef={inputRef}
    >
      <PopoverTrigger>{children}</PopoverTrigger>
      <Portal>
        <PopoverContent width={"inherit"}>
          <PopoverHeader>
            <InputGroup>
              <InputLeftElement pointerEvents="none">
                <FaSearch />
              </InputLeftElement>
              <Input
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck="false"
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </InputGroup>
          </PopoverHeader>
          <PopoverBody mb={2}>
            {
              <RadioGroup>
                <Stack>
                  {options === undefined && <Spinner />}
                  {options !== undefined && options.length < 1 && (
                    <Text
                      cursor={"default"}
                      userSelect={"none"}
                      color={"gray.500"}
                      fontSize={"sm"}
                      px={2}
                      pt={2}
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
