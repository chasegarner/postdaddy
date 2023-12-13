import { defineStyleConfig } from "@chakra-ui/react";
import { StyleFunctionProps } from "@chakra-ui/theme-tools";

const menuTheme = defineStyleConfig({
  baseStyle: (props: StyleFunctionProps) => ({
    divider: {
      borderColor: props.colorMode === "light" ? "inherit" : "gray.600",
    },
  }),
});

export default menuTheme;
