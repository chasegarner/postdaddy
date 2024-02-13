import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { HStack, Icon, Text } from "@chakra-ui/react";
import { FaExclamationTriangle } from "react-icons/fa";

export function AuthorizationError() {
  const isDesktop = useIsDesktop();
  return (
    <HStack>
      <Icon as={FaExclamationTriangle} color="red.500" />
      <Text color="red.500" fontWeight="medium">
        {isDesktop
          ? "Account must be relinked to PostDaddy"
          : "Relink required"}
      </Text>
    </HStack>
  );
}
