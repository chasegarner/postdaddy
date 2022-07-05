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

interface Props extends FlexProps {
  hasTeams: boolean;
  selectedTeam?: Team;
}

export const AccountSwitcherButton = (props: Props) => {
  const userInfo = useUserInfo();
  const buttonProps = useMenuButton(props);
  const hasEnteredName = userInfo.state.userInfo.name !== undefined;
  const nameOfUser =
    userInfo.state.userInfo.name ?? userInfo.state.userInfo.email;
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
          src={userInfo.state.userInfo.profilePicture}
          size={"sm"}
          name={userInfo.state.userInfo.email}
        ></Avatar>
        <Box textAlign="start">
          <Box isTruncated fontWeight="semibold">
            {!props.selectedTeam &&
              (userInfo.state.userInfo.name ?? userInfo.state.userInfo.email)}
            {props.selectedTeam && props.selectedTeam.name}
          </Box>
          <Box fontSize="xs" color="gray.400">
            {!props.selectedTeam &&
              (props.hasTeams
                ? "Personal Account"
                : hasEnteredName
                ? userInfo.state.userInfo.email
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
