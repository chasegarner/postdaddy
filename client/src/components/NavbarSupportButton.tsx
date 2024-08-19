import React from "react";
import { FaQuestionCircle } from "react-icons/fa";
import { IconButton, IconButtonProps, Link } from "@chakra-ui/react";
import { HelpPaths } from "@/routes";

interface Props {
  highlightColor: IconButtonProps["backgroundColor"];
}

export function NavbarSupportButton(props: Props) {
  const { highlightColor } = props;

  return (
    <IconButton
      as={Link}
      _hover={{ backgroundColor: highlightColor }}
      aria-label="PostDaddy help"
      borderRadius="full"
      color="white"
      fontSize="1.1rem"
      icon={<FaQuestionCircle />}
      variant="ghost"
      href={HelpPaths.Home}
      isExternal
    />
  );
}
