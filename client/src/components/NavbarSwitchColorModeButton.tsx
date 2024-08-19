import React from "react";
import { IconButton, IconButtonProps, useColorMode } from "@chakra-ui/react";
import { FaMoon, FaSun } from "react-icons/fa";
import { useActionModal } from "./ActionDialog";
import { SwitchColorModeModal } from "./SwitchColorModeModal";

interface Props {
  highlightColor: IconButtonProps["backgroundColor"];
}

export function NavbarSwitchColorModeButton(props: Props) {
  const { highlightColor } = props;
  const colorMode = useColorMode();
  const { pushModal } = useActionModal();

  return (
    <IconButton
      _hover={{ backgroundColor: highlightColor }}
      aria-label="Change color mode"
      borderRadius="full"
      color="white"
      fontSize="1.1rem"
      icon={colorMode.colorMode === "light" ? <FaMoon /> : <FaSun />}
      onClick={() => pushModal(SwitchColorModeModal, {})}
      variant="ghost"
    />
  );
}
