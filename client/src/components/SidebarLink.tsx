import {
  As,
  Button,
  ButtonProps,
  HStack,
  Icon,
  Tag,
  Text,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import { BsFillCaretRightFill } from "react-icons/bs";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";

interface SidebarLinkProps extends ButtonProps {
  icon?: As;
  location?: string;
  matchLocation?: string;
  badge?: string;
}

export const SidebarLink = (props: SidebarLinkProps) => {
  const {
    children,
    icon = BsFillCaretRightFill,
    location,
    matchLocation,
    badge,
    ...buttonProps
  } = props;
  const activeStyle = { color: "white", bg: mode("blue.700", "gray.600") };
  const currentLocation = useLocation();
  const active =
    location && currentLocation.pathname.startsWith(matchLocation ?? location);
  const innerContent = (
    <HStack width={"100%"} spacing={"3"} alignItems="center">
      <HStack spacing={"3"}>
        <Icon as={icon} boxSize="5" color="on-accent-subtle" />
        <Text>{children}</Text>
      </HStack>
      {badge && (
        <Tag variant={"solid"} size="sm" colorScheme={"red"}>
          {badge}
        </Tag>
      )}
    </HStack>
  );
  if (location && !buttonProps.isDisabled) {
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
