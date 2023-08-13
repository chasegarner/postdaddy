import { Avatar, Flex, useMenuButton } from "@chakra-ui/react";
import * as React from "react";
import { useApplicationContext } from "../context/UserInfoContext";

interface Props {}

export function NavbarUserButton(props: Props) {
  const { user } = useApplicationContext();
  const buttonProps = useMenuButton();
  return (
    <Flex
      align="center"
      // flex={1}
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
      rounded="full"
      transition="all 0.2s"
      userSelect="none"
    >
      <Avatar name={user.email} size="sm" src={user.profile_picture} />
    </Flex>
  );
}
