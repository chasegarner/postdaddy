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
  getOptions: (query: string) => Promise<RadioOption[] | undefined>;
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

  // Also include "loading" and "error"
  const [options, setOptions] = React.useState<RadioOption[] | undefined>();

  const [loading, setLoading] = React.useState(false);

  async function loadOptions() {
    setLoading(true);
    const loadedOptions = await getOptions(query.trim().toLowerCase());
    setLoading(false);
    setOptions(loadedOptions);
  }

  // TODO: getOptions should be memoized in parent components
  React.useEffect(() => {
    loadOptions();
  }, [query, getOptions]);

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
                  {loading === true && <Spinner />}
                  {loading === false &&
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
