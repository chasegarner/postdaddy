import { Avatar, Box, Flex, HStack, useMenuButton } from "@chakra-ui/react";
import * as React from "react";
import { HiSelector } from "react-icons/hi";
import { useApplicationData } from "../context/ApplicationStateContext";
import { Team } from "../model/app-context";

interface Props {
  hasTeams: boolean;
  selectedTeam?: Team;
}

export function AccountSwitcherButton(props: Props) {
  const { user } = useApplicationData();
  const buttonProps = useMenuButton();
  const hasEnteredName = user.name !== "";
  const nameOfUser = hasEnteredName ? user.name : user.email;
  return (
    <Flex
      as="button"
      {...buttonProps}
      _active={{ bg: "gray.600" }}
      _focus={{ shadow: "outline" }}
      alignItems="center"
      bg="gray.700"
      cursor="pointer"
      display="flex"
      fontSize="sm"
      outline="0"
      px="3"
      py="2"
      rounded="lg"
      transition="all 0.2s"
      userSelect="none"
      w="full"
    >
      <HStack flex="1" spacing="3">
        <Avatar name={user.email} size="sm" src={user.profile_picture} />
        <Box textAlign="start">
          <Box fontWeight="semibold">
            {!props.selectedTeam && nameOfUser}
            {props.selectedTeam && props.selectedTeam.name}
          </Box>
          <Box color="gray.400" fontSize="xs">
            {!props.selectedTeam &&
              (props.hasTeams
                ? "Personal Account"
                : hasEnteredName
                ? user.email
                : null)}
            {props.selectedTeam && `Logged in as ${nameOfUser}`}
          </Box>
        </Box>
      </HStack>
      <Box color="gray.400" fontSize="lg">
        <HiSelector />
      </Box>
    </Flex>
  );
}
