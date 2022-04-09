import { Button, Flex, Stack, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";
import { FiBarChart2, FiCheckSquare, FiHome } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";
import { SideNavButton } from "./SideNavButton";

export const Sidebar = () => (
  <Flex as="section" minH="100vh" bg="bg-canvas">
    <Flex
      flex="1"
      bg="bg-surface"
      overflowY="auto"
      boxShadow={useColorModeValue("sm", "sm-dark")}
      maxW={{ base: "full", sm: "xs" }}
      py={{ base: "6", sm: "8" }}
      px={{ base: "4", sm: "6" }}
    >
      <Stack width={"100%"} justify="space-between" spacing="1">
        <Stack spacing={{ base: "5", sm: "6" }} shouldWrapChildren>
          <Logo as={Link} to="/" />
          <Stack spacing="1">
            <SideNavButton label="Features" icon={FiHome} />
            <SideNavButton
              label="Pricing"
              icon={FiBarChart2}
              aria-current="page"
            />
            <SideNavButton label="FAQs" icon={FiCheckSquare} />
          </Stack>
        </Stack>
        <Stack spacing={{ base: "5", sm: "6" }}>
          <Stack spacing="3">
            <Button colorScheme={"blue"} as={Link} to="/sign-up">
              Try for Free
            </Button>
            <Button as={Link} to="/login">
              Login
            </Button>
          </Stack>
        </Stack>
      </Stack>
    </Flex>
  </Flex>
);
