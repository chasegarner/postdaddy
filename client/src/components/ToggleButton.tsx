import {
  Button,
  ButtonProps,
  useBoolean,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";

interface Props extends Omit<ButtonProps, "onClick"> {
  toggleColor?: ButtonProps["backgroundColor"];
  onOn?: () => void;
  onOff?: () => void;
}

export function ToggleButton(props: Props) {
  const [toggle, setToggle] = useBoolean();

  const { onOn, onOff, toggleColor, ...buttonProps } = props;

  const activeColor = useColorModeValue("gray.200", "gray.700");

  return (
    <Button
      _checked={{
        backgroundColor: activeColor,
      }}
      backgroundColor={"bg-canvas"}
      border="1px"
      borderColor={useColorModeValue("gray.200", "whiteAlpha.300")}
      aria-checked={toggle}
      onClick={() => {
        const newValue = !toggle;
        if (newValue) {
          onOn?.();
        } else {
          onOff?.();
        }
        setToggle.toggle();
      }}
      {...buttonProps}
    ></Button>
  );
}
