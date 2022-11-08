import {
  As,
  Button,
  ButtonProps,
  defineStyle,
  defineStyleConfig,
  HStack,
  Icon,
  IconButton,
  IconButtonProps,
  Tag,
  Text,
  Tooltip,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import { BsFillCaretRightFill } from "react-icons/bs";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";

interface SidebarButtonProps extends ButtonProps {
  icon: IconButtonProps["icon"];
  location?: string;
  badge?: string;
  hoverText: string;
}

const xl = defineStyle({
  fontSize: "xl",
  px: "6",
  h: "16",
  borderRadius: "md",
});

export const buttonTheme = defineStyleConfig({
  sizes: { xl },
});

export const SidebarButton = (props: SidebarButtonProps) => {
  const {
    children,
    icon = BsFillCaretRightFill,
    location,
    badge,
    hoverText,
    ...buttonProps
  } = props;
  const activeStyle = { color: "white", bg: mode("blue.700", "gray.600") };
  const currentLocation = useLocation();
  const active = location && currentLocation.pathname.startsWith(location);

  if (location && !buttonProps.isDisabled) {
    const activeProps = active ? activeStyle : {};
    return (
      <Tooltip
        fontSize={"18"}
        label={props.hoverText}
        placement="right"
        px="10"
        gutter={16}
      >
        <IconButton
          aria-label="LOL"
          icon={props.icon}
          variant="ghost-on-accent"
          as={Link}
          to={location}
          rounded="full"
          cursor="pointer"
          _hover={activeStyle}
          transition="background .1s ease-out"
          size={"xl"}
          fontSize={24}
          {...activeProps}
          {...buttonProps}
        />
      </Tooltip>
    );
  }
  return (
    <Tooltip
      fontSize={"18"}
      label={props.hoverText}
      placement="right"
      px="10"
      gutter={16}
    >
      <IconButton
        aria-label="LOL"
        icon={props.icon}
        variant="ghost-on-accent"
        as="a"
        rounded="full"
        cursor="pointer"
        _hover={activeStyle}
        transition="background .1s ease-out"
        size={"xl"}
        fontSize={24}
        {...buttonProps}
      />
    </Tooltip>
  );
};
