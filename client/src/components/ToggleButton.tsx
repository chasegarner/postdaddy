import { Button, ButtonProps, IconButton, useBoolean } from "@chakra-ui/react";
import React from "react";

interface Props
  extends Omit<
    ButtonProps,
    "onClick" | "children" | "leftIcon" | "aria-label"
  > {
  toggleColor?: ButtonProps["backgroundColor"];
  onOn?: () => void;
  onOff?: () => void;
  initialState?: boolean;
  children?: React.ReactNode;
  icon?: React.ReactElement;
  "aria-label": string;
}

export function ToggleButton(props: Props) {
  const {
    onOn,
    onOff,
    toggleColor,
    initialState,
    children,
    icon,
    ...buttonProps
  } = props;
  const [toggle, setToggle] = useBoolean(initialState ?? false);

  const onClick = () => {
    const newValue = !toggle;
    if (newValue) {
      onOn?.();
    } else {
      onOff?.();
    }
    setToggle.toggle();
  };

  if (children === undefined) {
    return (
      <IconButton
        aria-checked={toggle}
        icon={icon}
        onClick={onClick}
        variant="highContrastOutline"
        {...buttonProps}
      />
    );
  }

  return (
    <Button
      aria-checked={toggle}
      leftIcon={icon}
      onClick={onClick}
      variant="highContrastOutline"
      {...buttonProps}
    >
      {children}
    </Button>
  );
}
