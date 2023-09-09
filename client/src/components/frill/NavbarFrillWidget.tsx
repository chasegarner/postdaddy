import React from "react";
import { FaNewspaper } from "react-icons/fa6";
import { useIsDesktop } from "../../hooks/desktop";
import { useFrillWidget } from "./hooks";
import { IconButton, IconButtonProps } from "@chakra-ui/react";

interface Props {
  highlightColor: IconButtonProps["backgroundColor"];
}

export function NavbarFrillWidget(props: Props) {
  const { highlightColor } = props;

  useFrillWidget("9017dd15-0612-40f7-a647-c4ea998e3856");
  const isDesktop = useIsDesktop();

  return (
    <IconButton
      _hover={{ backgroundColor: highlightColor }}
      aria-label="Show product updates"
      borderRadius="full"
      color="white"
      fontSize="1.1rem"
      icon={<FaNewspaper />}
      variant="ghost"
      className="frill"
    />
  );
}
