import React from "react";
import { Button, ButtonProps } from "@chakra-ui/react";
import { Link } from "gatsby";

interface Props {
  location: string;
  buttonProps?: ButtonProps;
  children?: React.ReactNode;
}

export function NavButton(props: Props) {
  // const currentLocation = window.location;
  const active = false;
  // const active = currentLocation.pathname === props.location;
  return (
    <Button
      disabled={active}
      as={Link}
      to={props.location}
      {...props.buttonProps}
    >
      {props.children}
    </Button>
  );
}
