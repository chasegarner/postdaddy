import React from "react";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { SignInScreen } from "../LoginWithLeftBackground/SignInScreen";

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

const LoginPage = () => {
  return (
    <ChakraProvider theme={theTheme}>
      <SignInScreen />
    </ChakraProvider>
  );
};

export default LoginPage;

export const Head: HeadFC = () => <SEO />;
