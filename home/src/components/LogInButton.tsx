import { Button, ButtonProps } from "@chakra-ui/react";
import { Link } from "gatsby";
import React from "react";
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
