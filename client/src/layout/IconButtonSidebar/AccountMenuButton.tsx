import React from "react";
import { useApplicationContext } from "../../context/UserInfoContext";
import {
  Avatar,
  Flex,
  Tooltip,
  TooltipProps,
  useColorModeValue,
  useDisclosure,
  useMenuButton,
} from "@chakra-ui/react";

interface Props {
  accentColor?: [string, string];
}

export function AccountMenuButton(props: Props) {
  const { user } = useApplicationContext();
  const buttonProps = useMenuButton();

  const { accentColor } = props;

  const accentColors = accentColor ?? ["blue.700", "gray.600"];
  const hoverStyle = {
    color: "white",
    bg: useColorModeValue(accentColors[0], accentColors[1]),
  };

  return (
    <ControlledTooltip
      fontSize={"18"}
      label={"Account + Usage"}
      placement="right"
      px="10"
      gutter={16}
    >
      <span>
        <Flex
          align={"center"}
          justify={"center"}
          flex={1}
          as="button"
          {...buttonProps}
          rounded="full"
          transition="background .1s ease-out"
          userSelect="none"
          cursor="pointer"
          boxSize={"60px"}
          _hover={hoverStyle}
          _active={hoverStyle}
        >
          <Avatar
            src={user.profile_picture}
            boxSize={"42px"}
            name={user.email}
          ></Avatar>
        </Flex>
      </span>
    </ControlledTooltip>
  );
}

export function ControlledTooltip({ children, ...props }: TooltipProps) {
  const { isOpen, onOpen, onClose } = useDisclosure();

  return (
    <div onMouseEnter={onOpen} onMouseLeave={onClose}>
      <Tooltip isOpen={isOpen} onClose={onClose} {...props}>
        {children}
      </Tooltip>
    </div>
  );
}
