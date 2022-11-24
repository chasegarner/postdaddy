import React from "react";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { SignupScreen } from "../LoginWithLeftBackground/SignupScreen";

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

const SignUpPage = () => {
  return (
    <ChakraProvider theme={theTheme}>
      <SignupScreen />
    </ChakraProvider>
  );
};

export default SignUpPage;

export const Head: HeadFC = () => <SEO />;
