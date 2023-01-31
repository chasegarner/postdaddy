import { Avatar, Flex, useMenuButton } from "@chakra-ui/react";
import * as React from "react";
import { useApplicationContext } from "../context/UserInfoContext";
import { Team } from "../model/app-context";

interface Props {
  hasTeams: boolean;
  selectedTeam?: Team;
}

export const CondensedAccountSwitcherButton = (props: Props) => {
  const { user } = useApplicationContext();
  const buttonProps = useMenuButton();
  return (
    <Flex
      align={"center"}
      width="100%"
      as="button"
      {...buttonProps}
      display="flex"
      alignItems="center"
      rounded="full"
      bg="gray.700"
      fontSize="sm"
      userSelect="none"
      cursor="pointer"
      outline="0"
      transition="all 0.2s"
      _active={{ bg: "gray.600" }}
      _focus={{ shadow: "outline" }}
    >
      <Avatar src={user.profile_picture} size={"md"} name={user.email}></Avatar>
    </Flex>
  );
};
