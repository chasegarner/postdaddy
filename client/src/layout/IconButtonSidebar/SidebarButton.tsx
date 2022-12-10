import {
  forwardRef,
  IconButton,
  IconButtonProps,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";

export interface SidebarButtonProps extends Omit<IconButtonProps, "icon"> {
  icon: IconButtonProps["icon"];
  active?: boolean;
  accentColor?: [string, string];
  badge?: string;
}

export const SidebarButton = forwardRef<SidebarButtonProps, "div">(
  (props, ref) => {
    const { children, icon, badge, accentColor, active, ...buttonProps } =
      props;

    const accentColors = accentColor ?? ["blue.700", "gray.600"];
    const hoverStyle = {
      color: "white",
      bg: useColorModeValue(accentColors[0], accentColors[1]),
    };

    const activeProps = active ? hoverStyle : {};

    return (
      <IconButton
        ref={ref}
        icon={props.icon}
        variant="ghost-on-accent"
        rounded="full"
        cursor="pointer"
        _hover={hoverStyle}
        transition="background .1s ease-out"
        size={"xl"}
        fontSize={24}
        {...buttonProps}
        {...activeProps}
      />
    );
  }
);
