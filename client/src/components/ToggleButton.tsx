import { Button, ButtonProps, useBoolean } from "@chakra-ui/react";
import React from "react";

interface Props extends Omit<ButtonProps, "onClick"> {
  toggleColor?: ButtonProps["backgroundColor"];
  onOn?: () => void;
  onOff?: () => void;
  initialState?: boolean;
}

export function ToggleButton(props: Props) {
  const [toggle, setToggle] = useBoolean(props.initialState ?? false);

  const { onOn, onOff, toggleColor, ...buttonProps } = props;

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
