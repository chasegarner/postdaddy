import { extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"] },
    config: {
      initialColorMode: "light",
      useSystemColorMode: false,
    },
  },
  theme
);

export default theTheme;
