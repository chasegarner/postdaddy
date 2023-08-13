import { Select, SelectProps } from "@chakra-ui/react";
import React from "react";
import { ContentClassification } from "../../../api/content";

interface Props extends Omit<SelectProps, "value" | "onChange"> {
  value: ContentClassification;
  onChange: (classification: ContentClassification) => void;
}

export function FileContentClassificationSelect(props: Props) {
  const { value, onChange, ...selectProps } = props;

  return (
    <Select
      onChange={(e) => {
        onChange(e.target.value as ContentClassification);
      }}
      value={value}
      {...selectProps}
    >
      <option value={"sfw" satisfies ContentClassification}>
        Not Sensitive (SFW)
      </option>
      <option value={"nsfw" satisfies ContentClassification}>
        Non-Adult NSFW
      </option>
      <option value={"adult" satisfies ContentClassification}>
        Adult NSFW
      </option>
    </Select>
  );
}
