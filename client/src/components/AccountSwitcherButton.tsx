import { Avatar, Box, Flex, HStack, useMenuButton } from "@chakra-ui/react";
import * as React from "react";
import { HiSelector } from "react-icons/hi";
import { useApplicationContext } from "../context/UserInfoContext";
import { Team } from "../model/app-context";

interface Props {
  hasTeams: boolean;
  selectedTeam?: Team;
}

export const AccountSwitcherButton = (props: Props) => {
  const { user } = useApplicationContext();
  const buttonProps = useMenuButton();
  const hasEnteredName = user.name !== "";
  const nameOfUser = hasEnteredName ? user.name : user.email;
  return (
    <Flex
      as="button"
      {...buttonProps}
      w="full"
      display="flex"
      alignItems="center"
      rounded="lg"
      bg="gray.700"
      px="3"
      py="2"
      fontSize="sm"
      userSelect="none"
      cursor="pointer"
      outline="0"
      transition="all 0.2s"
      _active={{ bg: "gray.600" }}
      _focus={{ shadow: "outline" }}
    >
      <HStack flex="1" spacing="3">
        <Avatar
          src={user.profile_picture}
          size={"sm"}
          name={user.email}
        ></Avatar>
        <Box textAlign="start">
          <Box fontWeight="semibold">
            {!props.selectedTeam && nameOfUser}
            {props.selectedTeam && props.selectedTeam.name}
          </Box>
          <Box fontSize="xs" color="gray.400">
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
      <Box fontSize="lg" color="gray.400">
        <HiSelector />
      </Box>
    </Flex>
  );
};
