import {
  Button,
  ButtonProps,
  HStack,
  IconButton,
  Menu,
  MenuButton,
  MenuProps,
} from "@chakra-ui/react";
import React from "react";
import { FaChevronDown } from "react-icons/fa";
import { useIsDesktop } from "../../../hooks/desktop";

type Props = Omit<ButtonProps, "children"> & {
  label: string;
  menuList: React.ReactNode;
  placement: MenuProps["placement"];
};

export function SplitMenuButton(props: Props) {
  const {
    label,
    menuList,
    placement,
    onClick,
    isLoading,
    isDisabled,
    width,
    ...rest
  } = props;

  const isDesktop = useIsDesktop();

  return (
    <HStack spacing={0}>
      <Button
        {...rest}
        onClick={onClick}
        isLoading={isLoading}
        isDisabled={isDisabled}
        borderRightRadius={0}
        flex={1}
        width={width}
      >
        {label}
      </Button>
      <Menu placement={placement}>
        <MenuButton
          {...rest}
          as={IconButton}
          borderLeft="1px"
          icon={<FaChevronDown />}
          borderColor="whiteAlpha.300"
          borderLeftRadius={0}
          isDisabled={isDisabled || isLoading}
          px={isDesktop ? undefined : 8}
        ></MenuButton>
        {menuList}
      </Menu>
    </HStack>
  );
}
