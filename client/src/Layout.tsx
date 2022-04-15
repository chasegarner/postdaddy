import { Container, Flex, Stack, useBreakpointValue } from "@chakra-ui/react";
import * as React from "react";
import { Outlet } from "react-router-dom";
import { Navbar } from "./layout/Navbar";
import { NotificationStack } from "./layout/NotificationStack";
import { Sidebar } from "./layout/Sidebar";

export const Layout = () => {
  const isDesktop = useBreakpointValue({ base: false, lg: true });
  return (
    <Flex
      as="section"
      direction={{ base: "column", lg: "row" }}
      height={{ base: "inherit", lg: "100vh" }}
      bg="bg-canvas"
    >
      {isDesktop ? <Sidebar /> : <Navbar />}
      <Container overflowY={"scroll"} py="8" flex="1">
        <Stack>
          <NotificationStack></NotificationStack>
          <Outlet />
        </Stack>
      </Container>
    </Flex>
  );
};

export default Layout;
