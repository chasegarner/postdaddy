import { extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import "@fontsource/georama/variable.css";
import "@fontsource/inter/variable.css";

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"] },
    config: {
      initialColorMode: "light",
      useSystemColorMode: false,
    },
    fonts: {
      heading: `GeoramaVariable, -apple-system, system-ui, sans-serif`,
      body: "InterVariable, -apple-system, system-ui, sans-serif",
    },
  },
  theme
);

export default theTheme;
