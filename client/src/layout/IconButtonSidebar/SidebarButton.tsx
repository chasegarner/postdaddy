import {
  Badge,
  Button,
  forwardRef,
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
    const badgeColor = useColorModeValue("red.500", "red.600");
    const hoverStyle = {
      color: "white",
      bg: useColorModeValue(accentColors[0], accentColors[1]),
    };

    const activeProps = active ? hoverStyle : {};

    return (
      <Button
        _hover={hoverStyle}
        cursor="pointer"
        fontSize={24}
        px={0}
        py={0}
        ref={ref}
        rounded="full"
        size="xl"
        transition="background .1s ease-out"
        variant="ghost-on-accent"
        // Commenting this fixes aria tabable
        {...buttonProps}
        {...activeProps}
      >
        {badge !== undefined && (
          <Badge
            as="span"
            bg={badgeColor}
            colorScheme="red"
            cursor="pointer"
            position="absolute"
            right="2px"
            size="sm"
            top="0px"
            userSelect="none"
            variant="solid"
          >
            {badge}
          </Badge>
        )}
        {icon}
      </Button>
    );
  },
);
