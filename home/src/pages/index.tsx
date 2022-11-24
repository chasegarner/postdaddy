import React from "react";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import Home from "../Home/Home";

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"], brand: theme["colors"].blue },
    config: {
      initialColorMode: "light",
      useSystemColorMode: true,
    },
  },
  theme
);

const IndexPage = () => {
  return (
    <ChakraProvider theme={theTheme}>
      <Layout>
        <Home />
      </Layout>
    </ChakraProvider>
  );
};

export default IndexPage;

export const Head: HeadFC = () => <SEO />;
