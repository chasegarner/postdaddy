import {
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  HStack,
  Heading,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { ToggleButton } from "../components/NavBarToggleButton";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "../components/UserMenu";
import { NavbarUserButton } from "../components/NavbarUserButton";

interface Props {
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export const Navbar = (props: Props) => {
  const { isOpen, onToggle, onClose } = useDisclosure();
  return (
    <Flex
      zIndex={1250}
      position={"sticky"}
      top={0}
      width="full"
      px={{ base: "4", md: "8" }}
      bg="bg-accent"
      height={"64px"}
      boxShadow={useColorModeValue("sm", "sm-dark")}
    >
      <Flex flex={1} justify="space-between" align={"center"}>
        <ToggleButton
          isOpen={isOpen}
          aria-label="Open Menu"
          onClick={onToggle}
        />
        <Heading
          userSelect={"none"}
          cursor={"default"}
          size="xs"
          color={"white"}
        >
          PostDaddy
        </Heading>
        <HStack>
          <UserMenu
            openSpooferWindow={props.openSpooferWindow}
            position="navbar"
          >
            <NavbarUserButton />
          </UserMenu>
        </HStack>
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
              openSpooferWindow={props.openSpooferWindow}
              clickAction={() => onClose()}
              isDesktop={props.isDesktop}
            />
          </DrawerContent>
        </Drawer>
      </Flex>
    </Flex>
  );
};
