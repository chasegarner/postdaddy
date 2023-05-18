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

export function PDEditable(props: Props) {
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
        size={size}
        ref={inputRef}
        value={value}
        onBlur={handleBlur}
        onChange={handleChange}
        isDisabled={isDisabled}
        placeholder={placeholder}
        {...textareaProps}
      />
    );
  }

  const usingPlaceholder = value === "";

  return (
    <Box
      color={usingPlaceholder ? placeholderColor : "inherit"}
      fontSize={size}
      flex={1}
      as="span"
      cursor={"text"}
      display={"inline-block"}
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
