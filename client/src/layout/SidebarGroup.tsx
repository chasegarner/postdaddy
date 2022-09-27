import {
  Box,
  Collapse,
  HStack,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";

interface Props {
  id: string;
  label: string;
  children: React.ReactNode;
  isCollapsable?: boolean;
  startOpen?: boolean;
}

export const SidebarGroup = (props: Props) => {
  const { label, children } = props;
  const { isOpen, onToggle } = useDisclosure({
    defaultIsOpen: getSidebarOpenState(props.id) ?? props.startOpen ?? false,
  });
  return (
    <Box>
      <HStack
        cursor={props.isCollapsable ? "pointer" : "default"}
        onClick={() => {
          setSidebarOpenState(props.id, !isOpen);
          onToggle();
        }}
      >
        <Text
          px="3"
          fontSize="sm"
          fontWeight="semibold"
          textTransform="uppercase"
          letterSpacing="wide"
          whiteSpace="pre"
          mb="3"
        >
          {props.isCollapsable && (isOpen ? "▼   " : "▶   ")}
          {label}
        </Text>
      </HStack>
      {props.isCollapsable && (
        <Collapse in={isOpen} animateOpacity>
          <Stack spacing="1">{children}</Stack>
        </Collapse>
      )}
      {!props.isCollapsable && <Stack spacing="1">{children}</Stack>}
    </Box>
  );
};

function setSidebarOpenState(sectionId: string, newState: boolean) {
  localStorage.setItem(getSidebarKey(sectionId), newState.toString());
}

function getSidebarOpenState(sectionId: string) {
  const value = localStorage.getItem(getSidebarKey(sectionId));
  if (value === null) {
    return undefined;
  }
  return value === "true";
}

function getSidebarKey(sectionId: string) {
  return `sidebar-${sectionId}`;
}
