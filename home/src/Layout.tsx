import { Box } from "@chakra-ui/react";
import * as React from "react";
import { Navbar } from "./Navbar/Navbar";

interface Props {
  children: JSX.Element;
}

export const Layout = (props: Props) => (
  <Box as="section" height="100vh" overflowY="auto">
    <Navbar />
    <Box>{props.children}</Box>
  </Box>
);
