import { defineStyleConfig } from "@chakra-ui/react";
import { mode, StyleFunctionProps } from "@chakra-ui/theme-tools";

const popoverTheme = defineStyleConfig({
  baseStyle: (props: StyleFunctionProps) => ({
    content: {
      borderWidth: "1px",
      boxShadow: mode("lg", "lg-dark")(props),
      borderRadius: "lg",
      background: "bg-surface",
      overflow: "hidden",
    },
    popper: {
      zIndex: "popover",
    },
  }),
});

export default popoverTheme;
