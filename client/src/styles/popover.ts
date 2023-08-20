import type { ComponentStyleConfig } from "@chakra-ui/theme";

export const correctedZIndexPopover: ComponentStyleConfig = {
  baseStyle: {
    popper: {
      zIndex: "popover",
    },
  },
};
