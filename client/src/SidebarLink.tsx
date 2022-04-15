import {
  As,
  Button,
  ButtonProps,
  HStack,
  Icon,
  Text,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import { BsFillCaretRightFill } from "react-icons/bs";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";

interface SidebarLinkProps extends Omit<ButtonProps, "onClick"> {
  icon?: As;
  location?: string;
  onButtonClick?: () => void;
}

export const SidebarLink = (props: SidebarLinkProps) => {
  const {
    children,
    icon = BsFillCaretRightFill,
    location,
    ...buttonProps
  } = props;
  const activeStyle = { color: "white", bg: mode("blue.700", "gray.600") };
  const currentLocation = useLocation();
  const active = currentLocation.pathname === location;
  const innerContent = (
    <HStack spacing={"3"}>
      <Icon as={icon} boxSize="5" color="on-accent-subtle" />
      <Text>{children}</Text>
    </HStack>
  );
  if (location) {
    const activeProps = active ? activeStyle : {};
    return (
      <Button
        variant="ghost-on-accent"
        justifyContent="start"
        as={Link}
        to={location}
        rounded="md"
        cursor="pointer"
        _hover={activeStyle}
        transition="background .1s ease-out"
        onClick={() => props.onButtonClick?.()}
        {...activeProps}
        {...buttonProps}
      >
        {innerContent}
      </Button>
    );
  }
  return (
    <Button
      variant="ghost-on-accent"
      justifyContent="start"
      as="a"
      rounded="md"
      cursor="pointer"
      _hover={activeStyle}
      transition="background .1s ease-out"
      {...buttonProps}
    >
      {innerContent}
    </Button>
  );
};
