import { Box } from "@chakra-ui/react";
import * as React from "react";
import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar/Navbar";

export const Layout = () => (
  <Box as="section" height="100vh" overflowY="auto">
    <Navbar />
    <Box>
      <Outlet />
    </Box>
  </Box>
);
