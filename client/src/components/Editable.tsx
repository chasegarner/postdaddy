import { Box, BoxProps, Textarea, TextareaProps } from "@chakra-ui/react";
import React from "react";
import { useEditable } from "../headless/editable";

interface Props {
  editable: ReturnType<typeof useEditable>;
  size?: TextareaProps["size"];
  placeholder?: string;
  placeholderColor?: BoxProps["color"];
  textareaProps?: Omit<
    TextareaProps,
    "ref" | "value" | "onBlur" | "onChange" | "isDisabled" | "placeholder"
  >;
  previewProps?: Omit<BoxProps, "onClick">;
}

export function PdEditable(props: Props) {
  const {
    editable,
    size,
    placeholder,
    placeholderColor,
    textareaProps,
    previewProps,
  } = props;
  const {
    editing,
    value,
    startEditing,
    handleBlur,
    handleChange,
    inputRef,
    isDisabled,
  } = editable;

  if (editing) {
    return (
      <Textarea
        isDisabled={isDisabled}
        onBlur={handleBlur}
        onChange={handleChange}
        placeholder={placeholder}
        ref={inputRef}
        size={size}
        value={value}
        {...textareaProps}
      />
    );
  }

  const usingPlaceholder = value === "";

  return (
    <Box
      as="span"
      color={usingPlaceholder ? placeholderColor : "inherit"}
      cursor="text"
      display="inline-block"
      flex={1}
      fontSize={size}
      onClick={() => {
        if (isDisabled !== true) {
          startEditing();
        }
      }}
      {...previewProps}
    >
      {usingPlaceholder ? placeholder : value}
    </Box>
  );
}
