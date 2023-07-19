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

export const Navbar = (props: Props) => {
  const applicationContext = useApplicationContext();
  const { isOpen, onToggle, onClose } = useDisclosure();
  const { pushModal } = useActionModal();
  const colorMode = useColorMode();
  const backgroundColor = useColorModeValue("bg-accent", "blue.900");
  const highlightColor = useColorModeValue("blue.700", "gray.600");

  const showBadge = applicationContext.context.reddit.post_stats.failed > 0;

  return (
    <Flex
      zIndex={1250}
      position={"sticky"}
      top={0}
      width="full"
      px={{ base: "4", md: "8" }}
      bg={backgroundColor}
      height={"64px"}
      boxShadow={useColorModeValue("sm", "sm-dark")}
    >
      <Grid
        alignItems={"center"}
        alignContent={"center"}
        flex={1}
        templateColumns={"1fr auto 1fr"}
      >
        <GridItem>
          <ToggleButton
            isOpen={isOpen}
            showBadge={showBadge}
            aria-label="Open Menu"
            onClick={onToggle}
          />
        </GridItem>
        <GridItem>
          <Heading
            userSelect={"none"}
            cursor={"default"}
            size="xs"
            color={"white"}
          >
            PostDaddy
          </Heading>
        </GridItem>
        <GridItem justifySelf={"right"}>
          <HStack spacing={3}>
            <IconButton
              _hover={{ backgroundColor: highlightColor }}
              borderRadius={"full"}
              fontSize={"1.1rem"}
              color="white"
              variant={"ghost"}
              aria-label="Change color mode"
              icon={colorMode.colorMode === "light" ? <FaMoon /> : <FaSun />}
              onClick={() => pushModal(SwitchColorModeModal, {})}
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
  );
};
