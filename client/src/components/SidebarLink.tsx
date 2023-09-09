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
  className?: string;
}

export function SidebarLink(props: SidebarLinkProps) {
  const {
    children,
    icon = BsFillCaretRightFill,
    location,
    matchLocation,
    badge,
    className,
    ...buttonProps
  } = props;
  const activeStyle = { color: "white", bg: mode("blue.700", "gray.600") };
  const currentLocation = useLocation();
  const active =
    location && currentLocation.pathname.startsWith(matchLocation ?? location);
  const innerContent = (
    <HStack alignItems="center" spacing="3" width="100%">
      <HStack spacing="3">
        <Icon as={icon} boxSize="5" color="on-accent-subtle" />
        <Text>{children}</Text>
      </HStack>
      {badge && (
        <Tag colorScheme="red" size="sm" variant="solid">
          {badge}
        </Tag>
      )}
    </HStack>
  );
  if (location && !buttonProps.isDisabled) {
    const activeProps = active ? activeStyle : {};
    return (
      <Button
        _hover={activeStyle}
        as={Link}
        cursor="pointer"
        justifyContent="start"
        rounded="md"
        to={location}
        transition="background .1s ease-out"
        variant="ghost-on-accent"
        className={className}
        {...activeProps}
        {...buttonProps}
      >
        {innerContent}
      </Button>
    );
  }
  return (
    <Button
      _hover={activeStyle}
      as="a"
      cursor="pointer"
      justifyContent="start"
      rounded="md"
      transition="background .1s ease-out"
      variant="ghost-on-accent"
      {...buttonProps}
    >
      {innerContent}
    </Button>
  );
}
