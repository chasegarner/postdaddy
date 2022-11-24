import React from "react";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { ResetPasswordView } from "../LoginWithLeftBackground/ResetPasswordView";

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

const ResetPasswordPage = () => {
  return (
    <ChakraProvider theme={theTheme}>
      <ResetPasswordView />
    </ChakraProvider>
  );
};

export default ResetPasswordPage;

export const Head: HeadFC = () => <SEO />;
