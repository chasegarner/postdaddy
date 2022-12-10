import {
  Box,
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { ToggleButton } from "../components/NavBarToggleButton";
import { Sidebar } from "./Sidebar";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export const Navbar = (props: Props) => {
  const { isOpen, onToggle, onClose } = useDisclosure();
  return (
    <Box
      zIndex={1000}
      position={"sticky"}
      top={0}
      width="full"
      py="4"
      px={{ base: "4", md: "8" }}
      bg="bg-accent"
    >
      <Flex justify="space-between" align={"center"}>
        <Text fontWeight={"medium"} fontSize={"2xl"} color={"white"}>
          PostDaddy
        </Text>
        <ToggleButton
          isOpen={isOpen}
          aria-label="Open Menu"
          onClick={onToggle}
        />
        <Drawer
          isOpen={isOpen}
          placement="left"
          onClose={onClose}
          isFullHeight
          preserveScrollBarGap
          // Only disabled for showcase
          trapFocus={false}
        >
          <DrawerOverlay />
          <DrawerContent>
            <Sidebar
              setLoggedIn={props.setLoggedIn}
              openSpooferWindow={props.openSpooferWindow}
              clickAction={() => onClose()}
              isDesktop={props.isDesktop}
            />
          </DrawerContent>
        </Drawer>
      </Flex>
    </Box>
  );
};
