import { Box, Stack, Textarea, TextareaProps } from "@chakra-ui/react";
import React from "react";
import { useEditable } from "../headless/editable";

interface Props {
  editable: ReturnType<typeof useEditable>;
  size?: TextareaProps["size"];
}

export function PDEditable(props: Props) {
  const { editable, size } = props;
  const { editing, value, startEditing, handleBlur, handleChange, inputRef } =
    editable;

  if (editing) {
    return (
      <Stack flex={1}>
        <Textarea
          size={size}
          ref={inputRef}
          value={value}
          onBlur={handleBlur}
          onChange={handleChange}
        />
      </Stack>
    );
  }

  return (
    <Stack flex={1}>
      <Box
        fontSize={size}
        flex={1}
        as="span"
        cursor={"text"}
        display={"inline-block"}
        onClick={startEditing}
      >
        {value}
      </Box>
    </Stack>
  );
}
