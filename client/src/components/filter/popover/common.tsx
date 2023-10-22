import { HStack, Radio, RadioProps } from "@chakra-ui/react";
import React from "react";

interface RadioOption {
  label: string | React.ReactElement;
  value: string;
}

interface NullRadioOption {
  label: string | React.ReactElement;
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
      _hover={{
        backgroundColor: "blackAlpha.100",
        borderRadius: "lg",
      }}
      align="center"
      px={2}
      width="100%"
    >
      <Radio
        flex={1}
        isChecked={checked}
        onChange={() =>
          onSelect(option.value === undefined ? undefined : option)
        }
        py={1}
        size={size}
      >
        {option.label}
      </Radio>
    </HStack>
  );
}
