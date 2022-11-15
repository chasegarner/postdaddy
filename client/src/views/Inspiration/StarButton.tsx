import { IconButton, IconButtonProps } from "@chakra-ui/react";
import React from "react";
import { FaRegStar, FaStar } from "react-icons/fa";

interface Props extends Omit<IconButtonProps, "icon"> {
  on: boolean;
}

export function StarButton(props: Props) {
  const { on, ...buttonProps } = props;
  return (
    <IconButton
      color={on ? "yellow.400" : "gray.400"}
      icon={on ? <FaStar /> : <FaRegStar />}
      {...buttonProps}
    />
  );
}
