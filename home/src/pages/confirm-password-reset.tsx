import React from "react";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { ResetPasswordConfirmView } from "../LoginWithLeftBackground/ResetPasswordConfirmView";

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

const ConfirmResetPasswordPage = () => {
  return (
    <ChakraProvider theme={theTheme}>
      <ResetPasswordConfirmView />
    </ChakraProvider>
  );
};

export default ConfirmResetPasswordPage;

export const Head: HeadFC = () => <SEO />;
