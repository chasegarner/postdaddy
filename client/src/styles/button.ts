import { defineStyle, defineStyleConfig, extendTheme } from "@chakra-ui/react";

const activeColorLight = "gray.200";
const activeColorDark = "gray.700";

const highContrastOutline = defineStyle({
  border: "1px",
  borderColor: "gray.200",
  backgroundColor: "transparent",
  _checked: {
    backgroundColor: activeColorLight,
  },
  _hover: {
    backgroundColor: activeColorLight,
  },
  _dark: {
    borderColor: "whiteAlpha.300",
    _checked: {
      backgroundColor: activeColorDark,
    },
    _hover: {
      backgroundColor: activeColorDark,
    },
  },
});

export const buttonTheme = defineStyleConfig({
  variants: { highContrastOutline },
});
