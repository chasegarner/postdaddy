import { Button, ButtonProps } from "@chakra-ui/react";
import React from "react";
import { Link } from "react-router-dom";
import { getLoggedIn } from "../utils";

interface Props extends ButtonProps {}

export function LogInButton(props: Props) {
  const loggedIn = getLoggedIn();
  return loggedIn ? null : (
    <Button as={Link} to="/login" {...props}>
      Login
    </Button>
  );
}
