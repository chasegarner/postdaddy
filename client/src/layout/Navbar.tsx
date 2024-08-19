import {
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  Grid,
  GridItem,
  HStack,
  Heading,
  useColorMode,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { ToggleButton } from "@/components/NavBarToggleButton";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "@/components/UserMenu";
import { NavbarUserButton } from "@/components/NavbarUserButton";
import { useActionModal } from "@/components/ActionDialog";
import { useApplicationData } from "@/context/ApplicationStateContext";
import { NavbarSupportButton } from "@/components/NavbarSupportButton";
import { NavbarSwitchColorModeButton } from "@/components/NavbarSwitchColorModeButton";

interface Props {
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export function Navbar(props: Props) {
  const appData = useApplicationData();
  const { isOpen, onToggle, onClose } = useDisclosure();
  const { pushModal } = useActionModal();
  const colorMode = useColorMode();
  const backgroundColor = useColorModeValue("bg-accent", "blue.900");
  const highlightColor = useColorModeValue("blue.700", "gray.600");

  const showBadge = appData.context.reddit.post_stats.failed > 0;

  return (
    <Flex
      bg={backgroundColor}
      boxShadow={useColorModeValue("sm", "sm-dark")}
      height="64px"
      position="sticky"
      px={{ base: "4", md: "8" }}
      top={0}
      width="full"
      zIndex={1250}
    >
      <Grid
        alignContent="center"
        alignItems="center"
        flex={1}
        templateColumns="1fr auto 1fr"
      >
        <GridItem>
          <HStack>
            <ToggleButton
              aria-label="Open Menu"
              isOpen={isOpen}
              onClick={onToggle}
              showBadge={showBadge}
            />
            <Heading color="white" cursor="default" size="xs" userSelect="none">
              PostDaddy
            </Heading>
          </HStack>
        </GridItem>
        <GridItem></GridItem>
        <GridItem justifySelf="right">
          <HStack spacing={1.5}>
            <HStack spacing={0}>
              <NavbarSwitchColorModeButton highlightColor={highlightColor} />
              <NavbarSupportButton highlightColor={highlightColor} />
            </HStack>
            <UserMenu
              openSpooferWindow={props.openSpooferWindow}
              position="navbar"
            >
              <NavbarUserButton />
            </UserMenu>
          </HStack>
        </GridItem>
      </Grid>
      <Drawer
        isFullHeight
        isOpen={isOpen}
        onClose={onClose}
        placement="left"
        preserveScrollBarGap
        // Only disabled for showcase
        trapFocus={false}
      >
        <DrawerOverlay />
        <DrawerContent>
          <Sidebar
            clickAction={() => onClose()}
            isDesktop={props.isDesktop}
            openSpooferWindow={props.openSpooferWindow}
          />
        </DrawerContent>
      </Drawer>
    </Flex>
  );
}
