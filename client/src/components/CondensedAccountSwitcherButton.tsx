import {
  Avatar,
  Box,
  Flex,
  FlexProps,
  HStack,
  Img,
  useMenuButton,
} from "@chakra-ui/react";
import * as React from "react";
import { HiSelector } from "react-icons/hi";
import { useUserInfo } from "../context/UserInfoContext";
import { Team } from "../model/app-context";

interface Props {
  hasTeams: boolean;
  selectedTeam?: Team;
}

export const CondensedAccountSwitcherButton = (props: Props) => {
  const userInfo = useUserInfo();
  const buttonProps = useMenuButton();
  const hasEnteredName = userInfo.state.userInfo.name !== undefined;
  const nameOfUser =
    userInfo.state.userInfo.name ?? userInfo.state.userInfo.email;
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
      <Avatar
        src={userInfo.state.userInfo.profilePicture}
        size={"md"}
        name={userInfo.state.userInfo.email}
      ></Avatar>
    </Flex>
  );
};
