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
  Text,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { NavButton } from "../components/NavButton";
import { Logo } from "../components/Logo";
import { Sidebar } from "./Sidebar";
import { ToggleButton } from "./ToggleButton";
import { TryItButton } from "../components/TryItButton";
import { LogInButton } from "../components/LogInButton";
import { Link } from "gatsby";

export const Navbar = () => {
  const isDesktop = useBreakpointValue(
    { base: false, lg: true },
    { fallback: "lg" }
  );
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
              <Text fontFamily={"heading"} fontSize={"2xl"}>
                PostDaddy
              </Text>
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
                <TryItButton />
                <LogInButton />
              </ButtonGroup>
            </HStack>
          ) : (
            <>
              <HStack spacing={4}>
                <TryItButton size={"sm"} />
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
