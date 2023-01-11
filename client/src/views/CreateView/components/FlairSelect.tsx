import { Text } from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { CustomSelect } from "../../../components/CustomSelect";

interface Props {
  flair: LinkFlair[] | undefined;
  selectedFlair: LinkFlair | undefined;
  onSelect: (flair: LinkFlair | undefined) => void;
}

const placeholder: LinkFlair = {
  id: "empty",
  bg: "",
  c: "d",
  t: "t",
  v: "(none)",
  m: true,
} as const;

export function FlairSelect(props: Props) {
  return (
    <CustomSelect
      items={props.flair ?? []}
      stringBuilder={(flair) => flair?.id ?? "(unknown)"}
      keyGetter={(flair) => flair?.id ?? "(empty)"}
      itemBuilder={(item, selected) => {
        if (!item) {
          return null;
        }
        return (
          <Text fontWeight={selected ? "extrabold" : "normal"}>
            {item.t === "t" ? item.v : item.f}
          </Text>
        );
      }}
      value={props.selectedFlair ?? placeholder}
      onChange={(item) => {
        props.onSelect(
          item === undefined
            ? undefined
            : item.id === "empty"
            ? undefined
            : item
        );
      }}
      isDisabled={props.flair === undefined || props.flair.length === 0}
      placeholder={placeholder}
    />
  );
}
