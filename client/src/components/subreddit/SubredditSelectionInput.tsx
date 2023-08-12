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
import { SubredditAutoCompleteInput } from "../SubredditAutoCompleteDropdown";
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
  showNsfw: boolean;
  size?: ResponsiveValue<"md" | "lg">;
}

export function SubredditSelectionInput(props: Props) {
  return (
    <FieldWrapper
      label={props.buttonLabel}
      onSubmit={() => props.onSubmit(props.value)}
      isInvalid={props.isInvalid ?? false}
      isLoading={props.isLoading}
      errorMessage={props.errorMessage}
      size={props.size}
    >
      <SubredditAutoCompleteInput
        value={props.value}
        isLoading={props.isLoading}
        onSubmit={(selectedValue) => {
          props.onSubmit(selectedValue);
        }}
        onChange={(currentValue) => {
          props.onChange(currentValue);
        }}
        submitOnBlur={false}
        showNsfw={props.showNsfw}
        size={props.size}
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
            isLoading={props.isLoading}
            onClick={() => props.onSubmit()}
            size={props.size}
            colorScheme="blue"
          >
            {props.label}
          </Button>
        )}
        {!isDesktop && (
          <IconButton
            icon={<FaArrowRight />}
            aria-label={props.label}
            size={props.size}
            isLoading={props.isLoading}
            colorScheme="blue"
            onClick={() => props.onSubmit()}
          />
        )}
      </HStack>
      <FormErrorMessage>
        {props.isInvalid && props.errorMessage}
      </FormErrorMessage>
    </FormControl>
  );
}
