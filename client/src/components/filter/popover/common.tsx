import { HStack, Radio, RadioProps } from "@chakra-ui/react";
import React from "react";

interface RadioOption {
  label: string;
  value: string;
}

interface NullRadioOption {
  label: string;
  value: undefined;
}

interface Props {
  option: RadioOption | NullRadioOption;
  checked: boolean;
  onSelect: (value: RadioOption | undefined) => void;
  size?: RadioProps["size"];
}

export function RadioPopoverButton(props: Props) {
  const { option, checked, onSelect, size } = props;

  return (
    <HStack
      px={2}
      _hover={{
        backgroundColor: "blackAlpha.100",
        borderRadius: "lg",
      }}
      align={"center"}
      width={"100%"}
    >
      <Radio
        onChange={() =>
          onSelect(option.value === undefined ? undefined : option)
        }
        py={1}
        flex={1}
        isChecked={checked}
        size={size}
      >
        {option.label}
      </Radio>
    </HStack>
  );
}
