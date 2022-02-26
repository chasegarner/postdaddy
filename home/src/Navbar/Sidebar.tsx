import { Icon } from "@chakra-ui/icons";
import {
  Divider,
  Flex,
  Input,
  InputGroup,
  InputLeftElement,
  Stack,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import {
  FiBarChart2,
  FiBookmark,
  FiCheckSquare,
  FiHelpCircle,
  FiHome,
  FiSearch,
  FiSettings,
  FiUsers,
} from "react-icons/fi";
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
          <Stack spacing="1">
            <SideNavButton label="Help" icon={FiHelpCircle} />
            <SideNavButton label="Settings" icon={FiSettings} />
          </Stack>
        </Stack>
      </Stack>
    </Flex>
  </Flex>
);
