import { Button, ButtonProps, useBoolean } from "@chakra-ui/react";
import React from "react";

interface Props extends Omit<ButtonProps, "onClick"> {
  toggleColor?: ButtonProps["backgroundColor"];
  onOn?: () => void;
  onOff?: () => void;
  initialState?: boolean;
}

export function ToggleButton(props: Props) {
  const { onOn, onOff, toggleColor, initialState, ...buttonProps } = props;
  const [toggle, setToggle] = useBoolean(initialState ?? false);

  return (
    <Button
      variant={"highContrastOutline"}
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
