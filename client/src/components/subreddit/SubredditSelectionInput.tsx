import React from "react";
import {
  Button,
  ButtonProps,
  FormControl,
  FormErrorMessage,
  HStack,
  IconButton,
  ResponsiveValue,
  useBreakpointValue,
} from "@chakra-ui/react";
import { SubredditAutoCompleteInput } from "@/components/SubredditAutoCompleteDropdown";
import { FaArrowRight } from "react-icons/fa";

interface Props {
  value: string;
  buttonLabel: string;
  isInvalid?: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
  onChange: (currentValue: string) => void;
  onSubmit: (currentValue: string) => void;
  onKeyDown?: (keyName: string) => void;
  showNsfw: boolean;
  size?: ResponsiveValue<"md" | "lg">;
}

export function SubredditSelectionInput(props: Props) {
  return (
    <FieldWrapper
      errorMessage={props.errorMessage}
      isInvalid={props.isInvalid ?? false}
      isLoading={props.isLoading}
      label={props.buttonLabel}
      onSubmit={() => props.onSubmit(props.value)}
      size={props.size}
    >
      <SubredditAutoCompleteInput
        isLoading={props.isLoading}
        onChange={(currentValue) => {
          props.onChange(currentValue);
        }}
        onSubmit={(selectedValue) => {
          props.onSubmit(selectedValue);
        }}
        onKeyDown={(keyName) => {
          props.onKeyDown?.(keyName);
        }}
        showNsfw={props.showNsfw}
        size={props.size}
        submitOnBlur={false}
        value={props.value}
      />
    </FieldWrapper>
  );
}

interface FieldWrapperProps {
  label: string;
  onSubmit: () => void;
  isInvalid: boolean;
  isLoading: boolean;
  errorMessage?: string;
  size?: ButtonProps["size"];
  children: React.ReactElement;
}

function FieldWrapper(props: FieldWrapperProps) {
  const isDesktop = useBreakpointValue(
    { base: false, lg: true },
    { fallback: "lg" },
  );
  return (
    <FormControl isInvalid={props.isInvalid}>
      <HStack spacing={isDesktop ? 5 : 2}>
        {props.children}
        {isDesktop && (
          <Button
            colorScheme="blue"
            isLoading={props.isLoading}
            onClick={() => props.onSubmit()}
            size={props.size}
          >
            {props.label}
          </Button>
        )}
        {!isDesktop && (
          <IconButton
            aria-label={props.label}
            colorScheme="blue"
            icon={<FaArrowRight />}
            isLoading={props.isLoading}
            onClick={() => props.onSubmit()}
            size={props.size}
          />
        )}
      </HStack>
      <FormErrorMessage>
        {props.isInvalid && props.errorMessage}
      </FormErrorMessage>
    </FormControl>
  );
}
