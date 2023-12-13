import { defineStyleConfig } from "@chakra-ui/react";
import { StyleFunctionProps } from "@chakra-ui/theme-tools";

const modalTheme = defineStyleConfig({
  baseStyle: (props: StyleFunctionProps) => ({
    dialog: {
      bg: props.colorMode === "light" ? "white" : "gray.800",
    },
  }),
});

export default modalTheme;
