import {
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  Grid,
  GridItem,
  HStack,
  Heading,
  IconButton,
  useColorMode,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { ToggleButton } from "../components/NavBarToggleButton";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "../components/UserMenu";
import { NavbarUserButton } from "../components/NavbarUserButton";
import { useActionModal } from "../components/ActionDialog";
import { SwitchColorModeModal } from "../components/SwitchColorModeModal";
import { useApplicationContext } from "../context/UserInfoContext";
import { FaMoon, FaSun } from "react-icons/fa";

interface Props {
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export function Navbar(props: Props) {
  const applicationContext = useApplicationContext();
  const { isOpen, onToggle, onClose } = useDisclosure();
  const { pushModal } = useActionModal();
  const colorMode = useColorMode();
  const backgroundColor = useColorModeValue("bg-accent", "blue.900");
  const highlightColor = useColorModeValue("blue.700", "gray.600");

  const showBadge = applicationContext.context.reddit.post_stats.failed > 0;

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
          <ToggleButton
            aria-label="Open Menu"
            isOpen={isOpen}
            onClick={onToggle}
            showBadge={showBadge}
          />
        </GridItem>
        <GridItem>
          <Heading color="white" cursor="default" size="xs" userSelect="none">
            PostDaddy
          </Heading>
        </GridItem>
        <GridItem justifySelf="right">
          <HStack spacing={3}>
            <IconButton
              _hover={{ backgroundColor: highlightColor }}
              aria-label="Change color mode"
              borderRadius="full"
              color="white"
              fontSize="1.1rem"
              icon={colorMode.colorMode === "light" ? <FaMoon /> : <FaSun />}
              onClick={() => pushModal(SwitchColorModeModal, {})}
              variant="ghost"
            />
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
