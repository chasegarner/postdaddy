import { Box, Flex, HStack, Image, Text, TextProps } from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { CustomSelect } from "../../../components/CustomSelect";

interface Props {
  flair: LinkFlair[] | undefined;
  selectedFlair: LinkFlair | undefined;
  onSelect: (flair: LinkFlair | undefined) => void;
  isInvalid?: boolean;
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
        return buildFlair(item);
      }}
      value={props.selectedFlair ?? placeholder}
      onChange={(item) => {
        props.onSelect(
          item === undefined
            ? undefined
            : item.id === "empty"
            ? undefined
            : item,
        );
      }}
      isDisabled={props.flair === undefined || props.flair.length === 0}
      isInvalid={props.isInvalid}
      placeholder={placeholder}
    />
  );
}

export function buildFlair(flair: LinkFlair) {
  const baseStyles: TextProps =
    flair.bg !== ""
      ? {
          backgroundColor: flair.bg,
          py: "0.5",
          px: "1.5",
          textColor: flair.c === "l" ? "white" : "black",
          borderRadius: "md",
          overflowX: "clip",
        }
      : {};
  if (flair.t === "t") {
    return (
      <Text display={"inline"} {...baseStyles}>
        {flair.v}
      </Text>
    );
  }
  return (
    <Flex height={"100%"} align={"center"}>
      <HStack spacing={0} {...baseStyles}>
        {flair.v.map((token, index) =>
          token.startsWith("https://") ? (
            <Image boxSize={"18px"} key={index} src={token} alt="flair-emoji" />
          ) : (
            <Text lineHeight={"normal"} key={index}>
              {token.replace(" ", "\u00a0")}
            </Text>
          ),
        )}
        <Text lineHeight={"normal"}>{"\u00a0"}</Text>
      </HStack>
    </Flex>
  );
}
