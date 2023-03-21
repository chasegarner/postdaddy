import React from "react";
import {
  Button,
  ButtonProps,
  FormControl,
  FormErrorMessage,
  HStack,
  ResponsiveValue,
} from "@chakra-ui/react";
import { SubredditAutoCompleteInput } from "../SubredditAutoCompleteDropdown";

interface Props {
  initialValue: string;
  buttonLabel: string;
  isInvalid?: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
  onSubmit: (currentValue: string) => void;
  showNsfw: boolean;
  size?: ResponsiveValue<"md" | "lg">;
}

export function SubredditSelectionInput(props: Props) {
  const [value, setValue] = React.useState(props.initialValue);

  return (
    <FieldWrapper
      label={props.buttonLabel}
      onSubmit={() => props.onSubmit(value)}
      isInvalid={props.isInvalid ?? false}
      isLoading={props.isLoading}
      errorMessage={props.errorMessage}
      size={props.size}
    >
      <SubredditAutoCompleteInput
        initialValue={props.initialValue}
        isLoading={props.isLoading}
        onSubmit={(selectedValue) => {
          setValue(selectedValue);
          props.onSubmit(selectedValue);
        }}
        onChange={(currentValue) => {
          setValue(currentValue);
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
  return (
    <FormControl isInvalid={props.isInvalid}>
      <HStack spacing={5}>
        {props.children}
        <Button
          isLoading={props.isLoading}
          onClick={() => props.onSubmit()}
          size={props.size}
          colorScheme="blue"
        >
          {props.label}
        </Button>
      </HStack>
      <FormErrorMessage>
        {props.isInvalid && props.errorMessage}
      </FormErrorMessage>
    </FormControl>
  );
}
