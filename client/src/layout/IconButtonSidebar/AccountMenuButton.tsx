import React from "react";
import { useApplicationData } from "../../context/ApplicationStateContext";
import {
  Avatar,
  Flex,
  Tooltip,
  useColorModeValue,
  useMenuButton,
} from "@chakra-ui/react";

interface Props {
  accentColor?: [string, string];
}

export function AccountMenuButton(props: Props) {
  const { user } = useApplicationData();
  const buttonProps = useMenuButton();

  const { accentColor } = props;

  const accentColors = accentColor ?? ["blue.700", "gray.600"];
  const hoverStyle = {
    color: "white",
    bg: useColorModeValue(accentColors[0], accentColors[1]),
  };

  return (
    <Tooltip
      fontSize="16"
      gutter={16}
      label="Account + Usage"
      placement="right"
      px="8"
    >
      <span>
        <Flex
          align="center"
          flex={1}
          justify="center"
          {...buttonProps}
          _focusVisible={{
            boxShadow: "outline",
          }}
          _hover={hoverStyle}
          boxSize="60px"
          cursor="pointer"
          role="button"
          rounded="full"
          tabIndex={0}
          transition="background .1s ease-out"
          userSelect="none"
        >
          <Avatar
            boxSize="42px"
            name={user.name !== "" ? user.name : user.email}
            src={user.profile_picture}
          />
        </Flex>
      </span>
    </Tooltip>
  );
}
