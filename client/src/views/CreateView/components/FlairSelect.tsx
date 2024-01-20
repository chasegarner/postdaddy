import { Flex, HStack, Image, Text, TextProps } from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { CustomSelect } from "../../../components/CustomSelect";

interface Props {
  flair: LinkFlair[] | undefined;
  selectedFlair: LinkFlair | undefined;
  onSelect: (flair: LinkFlair | undefined) => void;
  isInvalid?: boolean;
  placeholderText?: string;
}

export function FlairSelect(props: Props) {
  const flairPlaceholder: LinkFlair = {
    id: "empty",
    bg: "",
    c: "d",
    t: "t",
    v: props.placeholderText ?? "(none)",
    m: true,
  } as const;

  return (
    <CustomSelect
      isDisabled={props.flair === undefined || props.flair.length === 0}
      isInvalid={props.isInvalid}
      itemBuilder={(item, selected) => {
        if (!item) {
          return null;
        }
        return buildFlair(item);
      }}
      items={props.flair ?? []}
      keyGetter={(flair) => flair?.id ?? "(empty)"}
      onChange={(item) => {
        props.onSelect(
          item === undefined
            ? undefined
            : item.id === "empty"
            ? undefined
            : item,
        );
      }}
      placeholder={flairPlaceholder}
      stringBuilder={(flair) => flair?.id ?? "(unknown)"}
      value={props.selectedFlair ?? flairPlaceholder}
    />
  );
}

export function buildFlair(flair: LinkFlair) {
  const baseStyles: TextProps =
    flair.bg === ""
      ? {}
      : {
          backgroundColor: flair.bg,
          py: "0.5",
          px: "1.5",
          textColor: flair.c === "l" ? "white" : "black",
          borderRadius: "md",
          overflowX: "clip",
        };
  if (flair.t === "t") {
    return (
      <Text display="inline" {...baseStyles}>
        {flair.v}
      </Text>
    );
  }
  return (
    <Flex align="center" height="100%">
      <HStack spacing={0} {...baseStyles}>
        {flair.v.map((token) =>
          token.startsWith("https://") ? (
            <Image alt="flair-emoji" boxSize="18px" key={token} src={token} />
          ) : (
            <Text key={token} lineHeight="normal">
              {token.replace(" ", "\u00A0")}
            </Text>
          ),
        )}
        <Text lineHeight="normal">{"\u00A0"}</Text>
      </HStack>
    </Flex>
  );
}
