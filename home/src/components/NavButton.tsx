import React from "react";
import { Button, ButtonProps } from "@chakra-ui/react";
import { Link, To, useLocation } from "react-router-dom";

interface Props {
  location: To;
  buttonProps?: ButtonProps;
  children?: React.ReactNode;
}

export function NavButton(props: Props) {
  const currentLocation = useLocation();
  const active = currentLocation.pathname === props.location;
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
