import {
  Box,
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { Sidebar } from "./Sidebar";
import { ToggleButton } from "../components/NavBarToggleButton";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
  openSpooferWindow: () => void;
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
      <Flex justify="space-between">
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
            />
          </DrawerContent>
        </Drawer>
      </Flex>
    </Box>
  );
};
