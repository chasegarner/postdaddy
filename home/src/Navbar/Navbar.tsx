import {
  Box,
  Button,
  ButtonGroup,
  Container,
  Drawer,
  DrawerCloseButton,
  DrawerContent,
  DrawerOverlay,
  Flex,
  HStack,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { Link } from "react-router-dom";
import { NavButton } from "../components/NavButton";
import { Logo } from "../components/Logo";
import { Sidebar } from "./Sidebar";
import { ToggleButton } from "./ToggleButton";

export const Navbar = () => {
  const isDesktop = useBreakpointValue({ base: false, lg: true });
  const { isOpen, onToggle, onClose } = useDisclosure();

  return (
    <Box
      zIndex={900}
      position={"sticky"}
      top={0}
      as="nav"
      bg="bg-surface"
      boxShadow={useColorModeValue("sm", "sm-dark")}
    >
      <Container py={{ base: "3", lg: "4" }}>
        <Flex justify="space-between">
          <HStack spacing="6">
            <Link to="/">
              <Logo bg={"on-accent"} color={"bg-accent"} />
            </Link>
            {isDesktop && (
              <ButtonGroup variant="ghost" spacing="1">
                <NavButton location={"/features"}>{"Features"}</NavButton>
                <NavButton location={"/pricing"}>{"Pricing"}</NavButton>
                <NavButton location={"/faqs"}>{"FAQs"}</NavButton>
              </ButtonGroup>
            )}
          </HStack>
          {isDesktop ? (
            <HStack spacing="4">
              <ButtonGroup variant="solid" spacing="4">
                <Button as={Link} to="/sign-up" colorScheme={"blue"}>
                  Try for Free
                </Button>
                <Button as={Link} to="/login">
                  Login
                </Button>
              </ButtonGroup>
            </HStack>
          ) : (
            <>
              <HStack spacing={4}>
                <Button
                  size={"sm"}
                  as={Link}
                  to="/sign-up"
                  colorScheme={"blue"}
                >
                  Try for Free
                </Button>
                <ToggleButton
                  isOpen={isOpen}
                  aria-label="Open Menu"
                  onClick={onToggle}
                />
              </HStack>
              <Drawer
                isOpen={isOpen}
                placement="right"
                onClose={onClose}
                isFullHeight
                preserveScrollBarGap
                // Only disabled for showcase
                trapFocus={false}
              >
                <DrawerOverlay />
                <DrawerContent>
                  <DrawerCloseButton />
                  <Sidebar />
                </DrawerContent>
              </Drawer>
            </>
          )}
        </Flex>
      </Container>
    </Box>
  );
};
